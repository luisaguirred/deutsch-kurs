// Helpers para escribir los reactivos. La opción correcta va SIEMPRE primero
// (shuffle:true la mezcla al mostrarla).
const R=(label,options)=>({type:'radio',label,options,correct_option:0,shuffle:true});
const TF=(label,v)=>({type:'truefalse',label,correct:v?'true':'false'});
const CK=(label,options,idx)=>({type:'check',label,options,correct:[],correct_options:idx,shuffle:true});
const MT=(label,pairs)=>({type:'match',label,items:pairs.map(([left,right])=>({left,right})),shuffle:true});
module.exports={R,TF,CK,MT};
