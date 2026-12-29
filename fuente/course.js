// Curso de alemán A1–C1 hacia B2–C1 en 2027 (pedido del 2026-12-29): las lecciones (l1–l4.js,
// a2-*.js …) con explicación en cada reactivo (explain/<nivel>.js), los formularios de práctica de
// cada lección (practice/<nivel>-lNN.js) y el modelo de tiempo que reparte las horas del MCER.
const fs=require('fs'),path=require('path');
const LEVELS=['A1','A2','B1','B2','C1'];
const FILES={A1:['l1','l2','l3','l4'],A2:['a2-1','a2-2','a2-3'],B1:['b1-1','b1-2','b1-3'],B2:['b2-1','b2-2','b2-3'],C1:['c1-1','c1-2','c1-3']};
// Horas de estudio que agrega cada nivel (acumuladas: A1 ~100, A2 ~200, B1 ~400, B2 ~600, C1 ~800)
const TARGET_H={A1:100,A2:100,B1:200,B2:200,C1:200};
const NAMES={A1:'Principiante',A2:'Básico',B1:'Intermedio',B2:'Intermedio alto',C1:'Avanzado'};
const pad=n=>String(n).padStart(2,'0');
const plain=s=>String(s).replace(/\{([^|}]*)\|[^}]*\}/g,'$1').replace(/<[^>]+>/g,' ');
const words=s=>plain(s).split(/\s+/).filter(Boolean).length;

// ── Modelo de tiempo (minutos). Se muestra en el sitio («Cómo se cuentan las horas»).
const WPM={A1:50,A2:70,B1:100,B2:130,C1:160};           // lectura atenta en alemán (hispanohablante)
const SPEECH_WPM=130;                                    // velocidad del audio
const ITEM_MIN={A1:1.5,A2:1.5,B1:2,B2:2,C1:2};           // reactivo + leer la explicación (unir = ×2)
const WRITE_WPM={A1:3,A2:4,B1:5,B2:6,C1:7};              // redactar; + 15 min de planear y revisar
const SPEAK_MIN=15;                                      // preparar, grabarse, escucharse y repetir
const VIDEO_X=3;                                         // ver el video, pausar, repetir los ejemplos
function itemsMin(level,qs){return (qs||[]).reduce((t,q)=>t+(q.type==='match'?2:1)*ITEM_MIN[level],0);}
const readMin=(level,text)=>2*words(text)/WPM[level];   // se lee dos veces
const listenMin=lines=>3*words(lines.map(l=>l[1]).join(' '))/SPEECH_WPM; // se escucha tres veces
const writeMin=(level,n)=>n/WRITE_WPM[level]+15;
function lessonMinutes(L){
  const lv=L.level;let m=0;
  if(L.vocab)m+=L.vocab.items.length*0.75+itemsMin(lv,L.vocab.q);
  if(L.dialog)m+=readMin(lv,L.dialog.lines.map(l=>l[1]).join(' '))+listenMin(L.dialog.lines)+itemsMin(lv,L.dialog.q);
  if(L.gram)m+=readMin(lv,L.gram.html.join(' '))+itemsMin(lv,L.gram.q);
  m+=itemsMin(lv,L.ueb);
  if(L.lesen)m+=readMin(lv,L.lesen.text.join(' '))+itemsMin(lv,L.lesen.q);
  if(L.hoer)m+=listenMin(L.hoer.lines)+itemsMin(lv,L.hoer.q);
  if(L.schreiben)m+=writeMin(lv,{A1:40,A2:80,B1:150,B2:200,C1:250}[lv]);
  return m;
}
function practiceMinutes(P){
  const lv=P.level;let m=0;
  if(P.intro)m+=readMin(lv,P.intro);
  for(const s of P.parts||[]){
    if(s.text)m+=readMin(lv,s.text.join(' '));
    if(s.lines)m+=listenMin(s.lines);
    if(s.note)m+=readMin(lv,s.note.join(' '));
    m+=itemsMin(lv,s.q);
    if(s.write)(s.write.tasks||[s.write]).forEach(w=>{m+=writeMin(lv,w.words);});
    if(s.speak)m+=SPEAK_MIN*(s.speak.tasks||[1]).length;
  }
  return m;
}
const videoMinutes=sec=>VIDEO_X*sec/60;

// ── Explicación automática de una pregunta de comprensión: la frase del texto que mejor coincide.
const STOP=new Set(('der die das den dem des ein eine einen einem einer und oder aber ist sind war waren bin bist hat haben hatte zu im in am an auf für mit von aus bei nach was wer wo wie wann warum welche welcher es er sie wir ihr ich du sie nicht kein keine ja nein auch sehr noch schon dann so als um '+
  'el la los las un una unos unas de del al y o pero es son qué quién dónde cómo cuándo por para con en a se lo su sus que no sí muy también').split(' '));
const toks=s=>(plain(s).toLowerCase().match(/[a-zäöüß0-9]+(?:[.,:][0-9]+)*/g)||[]).map(w=>w.length>5?w.replace(/(en|er|es|e|n|s)$/,''):w);
const units=paras=>paras.flatMap(p=>{const x=plain(p).replace(/\s+/g,' ').trim();if(!x)return[];return x.split(/\s+/).length<=40?[x]:x.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ"„(])/).map(y=>y.trim()).filter(Boolean);});
function evidence(level,q,where,lines){
  const de=!['A1','A2'].includes(level);
  let ans='';
  if(q.type==='radio')ans=q.options[q.correct_option??0];
  else if(q.type==='check')ans=q.correct_options.map(i=>q.options[i]).join(' ');
  else if(q.type==='match')ans=q.items.map(x=>x.left+' '+x.right).join(' ');
  const A=new Set(toks(ans).filter(w=>!STOP.has(w))),Qs=new Set(toks(q.label).filter(w=>!STOP.has(w)));
  let best=null,bs=0;
  lines.forEach((l,i)=>{const w=new Set(toks(l));let sc=0;A.forEach(x=>{if(w.has(x))sc+=2;});Qs.forEach(x=>{if(w.has(x))sc+=1;});if(sc>bs){bs=sc;best=i;}});
  const tf=q.type==='truefalse'?(q.correct==='true'?(de?'Richtig. ':'Verdadero. '):(de?'Falsch. ':'Falso. ')):'';
  const W=de?{text:'Text',audio:'Audio',dialog:'Dialog'}[where]:{text:'el texto',audio:'el audio',dialog:'el diálogo'}[where];
  if(best==null)return tf+(de?`Lies bzw. hör den ${W} noch einmal.`:`Vuelve a revisar ${W} y busca la respuesta.`);
  const cita=/\?["“]?$/.test(lines[best])&&lines[best+1]?`${lines[best]} … ${lines[best+1]}`:lines[best];
  return tf+(de?`Im ${W}: «${cita}»`:`En ${W}: «${cita}»`);
}

// ── Lecciones (con explicaciones)
let _lessons=null;
function lessons(){
  if(_lessons)return _lessons;_lessons=[];
  for(const LEVEL of LEVELS){
    const lv=LEVEL.toLowerCase();
    const E=fs.existsSync(path.join(__dirname,'explain',lv+'.js'))?require('./explain/'+lv):{};
    const ET=fs.existsSync(path.join(__dirname,'explain',lv+'-texts.js'))?require('./explain/'+lv+'-texts'):{};
    for(const src of FILES[LEVEL].flatMap(f=>require('./'+f))){
      const L=JSON.parse(JSON.stringify(src));L.level=LEVEL;L.key=`${LEVEL}-${pad(L.n)}`;
      const ex={...(E[L.n]||{}),...(ET[L.n]||{})};
      // {V,D,G,P,R,H}: escritas a mano por sección; D (diálogo), R (lectura) y H (audio) se citan solas si faltan.
      const S={V:L.vocab?.q||[],D:L.dialog?.q||[],G:L.gram?.q||[],P:L.ueb||[],R:L.lesen?.q||[],H:L.hoer?.q||[]};
      for(const [k,list] of Object.entries(S)){
        const e=ex[k]||[];
        if(e.length&&e.length!==list.length)throw new Error(`Explicaciones ${L.key} ${k}: ${e.length} para ${list.length}`);
        list.forEach((q,i)=>{if(e[i])q.explanation=e[i];});
      }
      const SRC={D:['dialog',(L.dialog?.lines||[]).map(([s,t])=>`${s}: ${plain(t).trim()}`)],R:['text',units(L.lesen?.text||[])],H:['audio',(L.hoer?.lines||[]).map(([s,t])=>`${s}: ${plain(t).trim()}`)]};
      for(const k of ['D','R','H'])S[k].forEach(q=>{if(!q.explanation)q.explanation=evidence(LEVEL,q,...SRC[k]);});
      _lessons.push(L);
    }
  }
  return _lessons;
}
// ── Prácticas: practice/<nivel>-lNN.js exporta un arreglo de prácticas de esa lección.
let _pr=null;
function practices(){
  if(_pr)return _pr;_pr=[];
  const dir=path.join(__dirname,'practice');
  if(!fs.existsSync(dir))return _pr;
  for(const LEVEL of LEVELS)for(let s=1;s<=13;s++){
    const f=path.join(dir,`${LEVEL.toLowerCase()}-l${pad(s)}.js`);if(!fs.existsSync(f))continue;
    require(f).forEach((P,i)=>{P.level=LEVEL;P.s=s;P.n=i+1;P.key=`${LEVEL}-${pad(s)}-P${P.n}`;
      for(const x of P.parts||[]){
        const lines=x.kind==='read'?units(x.text):x.kind==='listen'?x.lines.map(([sp,t])=>`${sp}: ${plain(t).trim()}`):null;
        (x.q||[]).forEach(q=>{
          if(!q.explanation&&q.type==='truefalse'&&q.correct==='false')throw new Error(`Falso sin explicación escrita: ${P.key} «${q.label}»`);
          if(!q.explanation){if(!lines)throw new Error(`Sin explicación: ${P.key} ${x.kind} «${q.label}»`);q.explanation=evidence(LEVEL,q,x.kind==='read'?'text':'audio',lines);}
        });
      }
      _pr.push(P);});
  }
  return _pr;
}
module.exports={LEVELS,FILES,TARGET_H,NAMES,pad,plain,words,lessons,practices,lessonMinutes,practiceMinutes,videoMinutes,
  MODEL:{WPM,SPEECH_WPM,ITEM_MIN,WRITE_WPM,SPEAK_MIN,VIDEO_X}};
