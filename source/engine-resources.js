// Read data only. Unsupported objects and expressions must never become combat inputs.
const EngineResources=(()=>{
  const numeric=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
  function dictionary(value) {
    return value && typeof value==='object' && !Array.isArray(value);
  }
  function unity(text){
    if(!/^--- !u!114\s/m.test(text))throw Error('只支持文本格式的 Unity MonoBehaviour / ScriptableObject .asset');
    const docs=text.split(/^--- !u!/m).slice(1);
    if(docs.length!==1 || !docs[0].startsWith('114 '))throw Error('同一文件包含多个 Unity 对象，请分开导出');
    const body=docs[0].replace(/^[^\n]*\n/,'');
    if(/(^|[\s:[{,])[&*][\w-]/m.test(body))throw Error('不支持 YAML 锚点或引用');
    const data=jsyaml.load(body,{schema:jsyaml.JSON_SCHEMA})?.MonoBehaviour;
    if(!dictionary(data))throw Error('缺少 MonoBehaviour 数据');
    const metadata=/^m_(ObjectHideFlags|CorrespondingSourceObject|PrefabInstance|PrefabAsset|GameObject|Enabled|EditorHideFlags|Script|Name|EditorClassIdentifier)$/;
    return Object.fromEntries(Object.entries(data).filter(([k])=>!metadata.test(k)));
  }
  function godot(text){
    if(!/^\s*\[gd_resource\b/.test(text))throw Error('缺少 Godot 文本资源头');
    const out=Object.create(null);
    let active=false,found=false;
    for(const line of text.split(/\r?\n/)){
      const t=line.trim();
      if(!t||t.startsWith(';')||t.startsWith('#'))continue;
      if(t.startsWith('[')){
        active=t==='[resource]';
        if(active&&found)throw Error('重复的 resource 段');
        found ||= active;
        continue;
      }
      if(!active)continue;
      const match=t.match(/^([\w\u3400-\u9fff]+)\s*=\s*(.*)$/);
      if(!match)throw Error('暂不支持多行表达式，请将数值导出为 JSON');
      const [,key,raw]=match;
      if(['script','resource_name','resource_local_to_scene'].includes(key))continue;
      if(Object.hasOwn(out,key))throw Error('Godot 重复属性 '+key);
      const v=raw.replace(/\s*;.*$/,'').trim();
      if(numeric.test(v))out[key]=v;
      else if(/^[\[{]/.test(v))out[key]=JSON.parse(v);
      else if(key==='name'||key==='version'||key==='projectId')out[key]=JSON.parse(v);
      else throw Error('无法静态读取 '+key+'，请将子资源或表达式导出为数字');
    }
    if(!found)throw Error('缺少 [resource] 段');
    return out;
  }
  async function read(file){
    if(file.size>2*1024*1024)throw Error('引擎文本资源上限为 2 MiB');
    const text=await file.text();
    if(/[\0\ufffd]/.test(text))throw Error('需要 UTF-8 文本资源，不支持二进制文件');
    const data=/\.asset$/i.test(file.name)?unity(text):godot(text);
    let count=0;
    function verify(value,depth){
      if(++count>10000||depth>10)throw Error('资源层级或字段数超限');
      if(value===null||typeof value==='boolean'||(typeof value==='number'&&!Number.isFinite(value)))throw Error('请检查无效数值或开关字段');
      if(typeof value==='object'){
        for(const [k,v] of Object.entries(value)){
          if(['__proto__','constructor','prototype','fileID','format'].includes(k))throw Error('不支持引用或保留字段 '+k);
          verify(v,depth+1);
        }
      }
    }
    verify(data,0);
    if(!Object.keys(data).length)throw Error('资源没有可读取的自定义属性');
    return {data};
  }
  return {read};
})();
