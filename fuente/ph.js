// Reactivos de las prácticas: la primera opción es la correcta (se mezclan al mostrarse) y cada
// reactivo lleva su explicación, que se ve si el alumno se equivoca.
const {R,TF,CK,MT}=require('./h');
const Q=(label,options,explanation)=>({...R(label,options),explanation});
const T=(label,v,explanation)=>({...TF(label,v),explanation});
const C=(label,options,idx,explanation)=>({...CK(label,options,idx),explanation});
const M=(label,pairs,explanation)=>({...MT(label,pairs),explanation});
module.exports={Q,T,C,M};
