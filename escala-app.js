window.iniciarEscala = function iniciarEscala(perfil) {
document.getElementById('kpiLojas').textContent = perfil.catalogo.length;
document.getElementById('lojasAutorizadas').textContent = perfil.catalogo.length + ' lojas';
const supervisoras = new Set(perfil.catalogo.map(item=>item.loja.sup));
for (const id of ['selSup', 'selSupMes']) {
  const select = document.getElementById(id);
  for (const opt of Array.from(select.options)) {
    if (opt.value && opt.value !== '*' && !supervisoras.has(opt.value)) opt.remove();
  }
}

const catalogo = perfil.catalogo;
const LOJAS = catalogo.map(item=>item.loja).filter(loja=>!loja.nova);
const TURNOS = Object.fromEntries(catalogo.map(item=>[item.cod_loja,item.turnos]));
window.ANALISE_ESCALA = Object.fromEntries(catalogo.filter(item=>item.analise).map(item=>[item.cod_loja,item.analise]));
const vendasDoCatalogo = catalogo.filter(item=>item.vendas);
window.VENDAS_DATA = Object.fromEntries(
  ['cupons_hora','cupons_dia','colaboradores','mensal','quadro_mensal','totais'].map(campo=>[
    campo, Object.fromEntries(vendasDoCatalogo.map(item=>[item.cod_loja,item.vendas[campo]]))
  ])
);
window.VENDAS_DATA.periodo = catalogo[0].periodo_vendas;

// ─── NAV ─────────────────────────────────────────────────────────────────────
window.nav = nav;
function nav(id, el){
  document.querySelectorAll('.panel').forEach(p=>p.classList.remove('on'));
  document.querySelectorAll('.sb-item').forEach(n=>n.classList.remove('on'));
  document.getElementById('panel-'+id).classList.add('on');
  if(el) el.classList.add('on');
}

// ─── DIST (garante min 2 por turno quando rc>4) ───────────────────────────────
function dist(n, t, rc){
  const m = rc>4 ? 2 : 1;
  if(t<=1) return [n];
  if(rc<=4){
    if(t===2){ const a=Math.ceil(n/2); return [a,n-a]; }
    const a=Math.ceil(n/3),b=n-a,c=Math.ceil(b/2); return [a,c,b-c];
  }
  // rc>4: nenhum turno ativo com <2
  if(t===2){
    if(n<m) return [n,0];
    if(n<m*2) return [n,0];
    const t2=Math.max(m,Math.floor(n/2)), t1=n-t2;
    return t1<m ? [m,n-m] : [t1,t2];
  }
  if(t===3){
    if(n<m*2) return [n,0,0];
    if(n<m*3){ const t3=n-m; return t3<m?[n,0,0]:[m,0,t3]; }
    const base=Math.floor(n/3), r=n%3;
    let t1=base,t2=base,t3=base;
    if(r>=1)t1++; if(r>=2)t3++;
    while(t2<m&&(t1>m||t3>m)){
      if(t1>=t3&&t1>m){t1--;t2++;}
      else if(t3>m){t3--;t2++;}
      else break;
    }
    return [t1,t2,t3];
  }
  return [n];
}

function distOk(d, rc){
  if(rc<=4) return true;
  return d.every(v=>v===0||v>=2);
}

// ─── ESCALAS ─────────────────────────────────────────────────────────────────
function renderEscalas(){
  const sup = document.getElementById('selSup').value;
  const c = document.getElementById('cEscalas');
  c.innerHTML='';
  const dias=['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
  const CLS=['cell-t1','cell-t2','cell-t3'];
  const LBL=['T1','T2','T3'];

  (sup?LOJAS.filter(l=>l.sup===sup):LOJAS).forEach(l=>{
    const tv = TURNOS[l.cod]||{sem:[["09:00","18:00"]],sab:[["09:00","13:00"]]};
    const nec = l.h5_40;
    const rc = Math.max(l.cons, nec);
    const DF=['SEG','TER','QUA','QUI'];
    const cnt={SEG:0,TER:0,QUA:0,QUI:0};

    // REGRA DEFINITIVA DE FOLGAS:
    // Sem DOM: 1 folga SEG-QUI (DOM fechado não conta)
    // Com DOM sem. que TRABALHA DOM: 2 folgas SEG-QUI (DOM trabalhado = 6 dias - 2 = 4 + DOM = 5)
    // Com DOM sem. que FOLGA DOM: 1 folga SEG-QUI (DOM já é a 2ª folga = 5 dias)
    // → Para mostrar as 2 semanas, geramos 2 conjuntos de folgas por colaborador
    const colabs=[];
    // Contadores separados para alocação equilibrada
    const cntA={SEG:0,TER:0,QUA:0,QUI:0}; // folgas na semana que trabalha DOM (2 folgas)
    const cntB={SEG:0,TER:0,QUA:0,QUI:0}; // folgas na semana que folga DOM (1 folga)
    const cntN={SEG:0,TER:0,QUA:0,QUI:0}; // folgas sem DOM (1 folga)

    function alocarFolgas(n, cnt2, nFolgas){
      // Alocar nFolgas dias para n colaboradores com validação de min 2 por turno
      const folgas=[];
      for(let i=0;i<n;i++){
        const fs=[];
        for(let f=0;f<nFolgas;f++){
          const disp=DF.filter(d=>!fs.includes(d));
          const sorted=disp.sort((a,b)=>cnt2[a]-cnt2[b]);
          let ok=false;
          for(const d of sorted){
            const jaF=folgas.reduce((a,x)=>a+(x.includes(d)?1:0),0);
            const nT=n-(jaF+1);
            if(distOk(dist(nT,tv.sem.length,rc),rc)){
              fs.push(d); cnt2[d]++; ok=true; break;
            }
          }
          if(!ok&&sorted.length>0){ fs.push(sorted[0]); cnt2[sorted[0]]++; }
        }
        folgas.push(fs);
      }
      return folgas;
    }

    if(l.dom){
      const nGrpA=Math.ceil(nec/2);
      const nGrpB=nec-nGrpA;
      // Sem. 1: GrpA trabalha DOM (2 folgas SEG-QUI), GrpB folga DOM (1 folga SEG-QUI)
      const folgasA1=alocarFolgas(nGrpA,cntA,2); // GrpA sem1: 2 folgas
      const folgasB1=alocarFolgas(nGrpB,cntB,1); // GrpB sem1: 1 folga
      // Sem. 2: GrpB trabalha DOM (2 folgas SEG-QUI), GrpA folga DOM (1 folga SEG-QUI)
      const cntA2={SEG:0,TER:0,QUA:0,QUI:0};
      const cntB2={SEG:0,TER:0,QUA:0,QUI:0};
      const folgasB2=alocarFolgas(nGrpB,cntA2,2); // GrpB sem2: 2 folgas
      const folgasA2=alocarFolgas(nGrpA,cntB2,1); // GrpA sem2: 1 folga

      for(let i=0;i<nec;i++){
        const co={id:i+1,folgas:[],turnos:{}};
        if(i<nGrpA){
          co.grupoDOM='A';
          co.folgasSem1=folgasA1[i];   // 2 folgas SEG-QUI (trabalha DOM)
          co.folgasSem2=folgasA2[i];   // 1 folga SEG-QUI + DOM folga
        } else {
          co.grupoDOM='B';
          co.folgasSem1=folgasB1[i-nGrpA]; // 1 folga SEG-QUI + DOM folga
          co.folgasSem2=folgasB2[i-nGrpA]; // 2 folgas SEG-QUI (trabalha DOM)
        }
        co.folgas=co.folgasSem1; // padrão para compatibilidade
        colabs.push(co);
      }
    } else {
      // Sem DOM: 1 folga SEG-QUI para todos
      for(let i=0;i<nec;i++){
        const co={id:i+1,folgas:[],turnos:{}};
        const sorted=DF.slice().sort((a,b)=>cntN[a]-cntN[b]);
        let ok=false;
        for(const d of sorted){
          const jaF=colabs.filter(x=>x.folgas.includes(d)).length;
          const nT=nec-(jaF+1);
          if(distOk(dist(nT,tv.sem.length,rc),rc)){
            co.folgas=[d]; cntN[d]++; ok=true; break;
          }
        }
        if(!ok){ co.folgas=[sorted[0]]; cntN[sorted[0]]++; }
        colabs.push(co);
      }
    }

    // Distribuir turnos por dia
    dias.forEach(d=>{
      const isSab=d==='SAB', isDom=d==='DOM', isFech=!l.dom&&isDom;
      const tv2=isSab?tv.sab:tv.sem;
      if(isFech){ colabs.forEach(co=>co.turnos[d]={tp:'fech'}); return; }
      if(isDom&&l.dom){
        const trab=colabs.filter(co=>co.grupoDOM==='A');
        const folg=colabs.filter(co=>co.grupoDOM==='B');
        const dd=dist(trab.length,tv2.length,rc);
        let idx=0;
        dd.forEach((q,ti)=>{ for(let i=0;i<q;i++) trab[idx++].turnos[d]={tp:'trab',ti,hr:tv2[ti][0]+'-'+tv2[ti][1]}; });
        folg.forEach(co=>co.turnos[d]={tp:'folga',dom:true});
        return;
      }
      const folg=colabs.filter(co=>co.folgas.includes(d));
      const trab=colabs.filter(co=>!co.folgas.includes(d));
      const dd=dist(trab.length,tv2.length,rc);
      let idx=0;
      dd.forEach((q,ti)=>{ for(let i=0;i<q;i++) trab[idx++].turnos[d]={tp:'trab',ti,hr:tv2[ti][0]+'-'+tv2[ti][1]}; });
      folg.forEach(co=>co.turnos[d]={tp:'folga'});
    });

    // Render tabela
    function renderRow(co, diasR){
      let r=`<tr style="${co.id%2?'':'background:#FAFBFD'}"><td class="td-col">C${co.id}</td>`;
      diasR.forEach(d=>{
        const t=co.turnos[d];
        let cell='';
        if(!t||t.tp==='fech') cell=`<span class="cell-fech">Fechado</span>`;
        else if(t.tp==='folga') cell=`<span class="cell-folga">Folga</span>`;
        else cell=`<span class="${CLS[t.ti]}"><span class="cell-lbl">${LBL[t.ti]}</span><span class="cell-hr">${t.hr}</span></span>`;
        r+=`<td>${cell}</td>`;
      });
      // Carga horária
      let total=0;
      diasR.forEach(d=>{ const t=co.turnos[d]; if(t&&t.tp==='trab'&&t.hr){ const p=t.hr.split('-'); if(p.length===2){ const [h1,m1]=p[0].split(':').map(Number); const [h2,m2]=p[1].split(':').map(Number); total+=(h2*60+m2)-(h1*60+m1); } } });
      const hh=Math.floor(total/60),mm=total%60;
      const cargaCor=total===504?'#1E7E34':total>504?'#C0392B':'#D4750A';
      r+=`<td style="text-align:center;font-weight:800;font-size:11px;background:#F0F4FF;color:${cargaCor};white-space:nowrap">${hh}h${mm>0?mm+'m':''}</td>`;
      r+=`</tr>`;
      return r;
    }

    function renderTabela(colabsT, diasT, label){
      let h='';
      if(label) h+=`<div style="padding:5px 14px;background:rgba(255,255,255,.1);font-size:10px;font-weight:800;color:rgba(255,255,255,.9)">${label}</div>`;
      h+=`<div class="esc-table"><table><thead><tr><th class="th-col">Colab.</th>`;
      diasT.forEach(d=>{ const cls=d==='SAB'?'th-sab':d==='DOM'?'th-dom':d==='SEX'?'th-sex':'th-seg'; h+=`<th class="${cls}">${d}</th>`; });
      h+=`<th style="background:#1A4A8A;color:#fff;text-align:center;white-space:nowrap">⏱ Carga</th></tr></thead><tbody>`;
      colabsT.forEach(co=>{ h+=renderRow(co,diasT); });
      h+=`</tbody></table></div>`;
      return h;
    }

    let h=`<div class="esc-wrap"><div class="esc-hdr">
      <span style="font-weight:900">${l.nome}</span>
      <span class="sp sp-${l.sup}">${l.sup}</span>
      ${l.dom?'<span class="esc-tag">🌞 DOM</span>':''}
      ${l.gc?'<span class="esc-tag">👩‍💼 Comp.</span>':''}
      <div class="tags"><span class="esc-tag">5X2 42H</span><span class="esc-tag">${nec} colaboradores${nec>l.h6?' ⚠️+'+l.delta_40:''}</span></div>
    </div>`;

    if(l.dom){
      // 2 semanas: cada colaborador alterna quem trabalha o DOM
      // Gerar escalas para semana 1 e semana 2
      // Cada semana tem folgas diferentes dependendo de quem trabalha DOM
      function buildSemana(semNum){
        const grpTrabalha=semNum===1?'A':'B';
        // Usar turnos corretos: semana que trabalha DOM usa sem_trab_dom, outra usa sem_folga_dom
        const tvSemTrab=tv.sem_trab_dom||tv.sem;   // turnos dias úteis quando trabalha DOM
        const tvSemFolga=tv.sem_folga_dom||tv.sem;  // turnos dias úteis quando folga DOM
        const trabDom=colabs.filter(x=>x.grupoDOM===grpTrabalha);
        const ddDom=dist(trabDom.length,(tv.dom_hr?1:tv.sem.length),rc);

        return colabs.map(co=>{
          const c2={id:co.id,grupoDOM:co.grupoDOM,turnos:{}};
          const folgasSem=semNum===1?co.folgasSem1:co.folgasSem2;
          // Este colaborador trabalha DOM nesta semana?
          const trabaDom=(co.grupoDOM===grpTrabalha);
          // Turnos dos dias úteis dependem de se trabalha ou folga DOM
          const tvSem=trabaDom?tvSemTrab:tvSemFolga;

          dias.forEach(d=>{
            const isSab=d==='SAB',isDom=d==='DOM';
            if(isDom){
              if(trabaDom){
                // Trabalha DOM: turno específico do domingo
                const domHr=tv.dom_hr||tvSemTrab[0];
                const idx2=trabDom.findIndex(x=>x.id===co.id);
                const nTurnos=1; // DOM tem 1 turno único
                c2.turnos[d]={tp:'trab',ti:0,hr:domHr[0]+'-'+domHr[1]};
              } else {
                c2.turnos[d]={tp:'folga'};
              }
            } else if(folgasSem.includes(d)){
              c2.turnos[d]={tp:'folga'};
            } else {
              const tv3=isSab?tv.sab:tvSem;
              const trabHoje=colabs.filter(x=>!(semNum===1?x.folgasSem1:x.folgasSem2).includes(d)&&x.grupoDOM===co.grupoDOM?true:!(semNum===1?x.folgasSem1:x.folgasSem2).includes(d));
              // Simplificado: todos que não estão de folga neste dia
              const trabHoje2=colabs.filter(x=>!(semNum===1?x.folgasSem1:x.folgasSem2).includes(d));
              const idxHoje=trabHoje2.findIndex(x=>x.id===co.id);
              const ddHoje=dist(trabHoje2.length,tv3.length,rc);
              let k=0,tiAtual=0;
              for(let ti=0;ti<ddHoje.length;ti++){for(let q=0;q<ddHoje[ti];q++){if(k===idxHoje)tiAtual=ti;k++;}}
              if(tiAtual<tv3.length){
                c2.turnos[d]={tp:'trab',ti:tiAtual,hr:tv3[tiAtual][0]+'-'+tv3[tiAtual][1]};
              } else {
                c2.turnos[d]={tp:'trab',ti:0,hr:tv3[0][0]+'-'+tv3[0][1]};
              }
            }
          });
          return c2;
        });
      }
      const sem1=buildSemana(1);
      const sem2=buildSemana(2);
      h+=renderTabela(sem1,dias,'📅 SEM. 1 — Grp A trabalha DOM · Grp B folga DOM');
      h+=`<div style="height:1px;background:rgba(26,74,138,.15);margin:0 8px"></div>`;
      h+=renderTabela(sem2,dias,'📅 SEM. 2 — Grp B trabalha DOM · Grp A folga DOM');
    } else {
      h+=renderTabela(colabs,dias,null);
    }

    h+=`</div>`;
    c.innerHTML+=h;
  });
}

// ─── SUPERVISORAS ─────────────────────────────────────────────────────────────
function renderSup(){
  const c=document.getElementById('cSup');
  const sups=['CANTIERI','LEIDI','DOUGLAS','MIRELE','ALINE'];
  let h='<div class="grid g2">';
  sups.forEach(s=>{
    const ls=LOJAS.filter(l=>l.sup===s);
    const th6=ls.reduce((a,l)=>a+l.h6,0);
    const th5=ls.reduce((a,l)=>a+l.h5_40,0);
    h+=`<div class="card"><div class="card-hdr"><span class="sp sp-${s}" style="background:rgba(255,255,255,.2);color:#fff">${s}</span>
      <span style="margin-left:8px">${ls.length} lojas</span>
      <div class="badge">${th6} → ${th5} (+${th5-th6})</div></div>
      <div class="card-body" style="padding:0"><table>
      <tr><th>Loja</th><th class="tn">6x1</th><th class="tn">5x2 42h</th><th class="tn">Δ</th></tr>`;
    ls.forEach(l=>{
      const dCor=l.delta_40>0?'color:var(--warn);font-weight:800':'color:var(--muted)';
      h+=`<tr><td style="font-weight:700">${l.nome}${l.gc?' <span style="font-size:9px;color:var(--muted)">Comp.</span>':''}</td>
        <td class="tn">${l.h6}</td><td class="tn" style="${dCor}">${l.h5_40}</td>
        <td class="tn" style="${dCor}">${l.delta_40>0?'+'+l.delta_40:'—'}</td></tr>`;
    });
    h+=`</table></div></div>`;
  });
  h+='</div>';
  c.innerHTML=h;
}

// ─── FINANCEIRO chart ─────────────────────────────────────────────────────────
function renderFin(){
  const sups=['CANTIERI','LEIDI','DOUGLAS','MIRELE','ALINE'];
  const deltas=sups.map(s=>LOJAS.filter(l=>l.sup===s).reduce((a,l)=>a+l.delta_40,0));
  new Chart(document.getElementById('chartFin'),{
    type:'bar',
    data:{labels:sups,datasets:[{label:'Δ colaboradores',data:deltas,
      backgroundColor:['#DBEAFE','#EDE9FE','#FEF3C7','#D1FAE5','#FCE7F3'],
      borderColor:['#1D4ED8','#6D28D9','#92400E','#065F46','#9D174D'],
      borderWidth:2,borderRadius:6}]},
    options:{responsive:true,plugins:{legend:{display:false}},
      scales:{y:{ticks:{stepSize:1},grid:{color:'#EEF2FF'}},x:{grid:{display:false}}}}
  });
}

// ─── AUMENTOS ────────────────────────────────────────────────────────────────
function renderAumentos(){
  const tb=document.getElementById('tbAumentos');
  const MOTIVO={
    21476:'2 turnos: com 1 folga → 4 trab → mín T2=2 exige 4',
    21478:'2 turnos: idem MISTER',
    21468:'3 turnos: mín 6 trab por dia exige +1',
    21481:'3 turnos: idem INDEPENDENCIA',
    21484:'2 turnos: idem MISTER',
    21486:'2 turnos: idem MISTER',
    19836:'2 turnos: idem MISTER',
    19837:'2 turnos: idem MISTER',
    19939:'3 turnos: mín 6 trab por dia',
    19985:'3 turnos: idem SÃO GONÇALO',
    20738:'2 turnos: idem MISTER',
    20782:'3 turnos: mín 6 trab por dia',
    21070:'2 turnos: idem MISTER',
    24128:'2 turnos: idem MISTER',
    910595:'3 turnos: +2 necessários'
  };
  LOJAS.filter(l=>l.delta_40>0).forEach(l=>{
    tb.innerHTML+=`<tr>
      <td style="font-weight:800">${l.nome}</td>
      <td><span class="sp sp-${l.sup}">${l.sup}</span></td>
      <td class="tn">${l.h6}</td>
      <td class="tn" style="color:var(--warn);font-weight:900">${l.h5_40}</td>
      <td class="tn" style="color:var(--warn);font-weight:900">+${l.delta_40}</td>
      <td style="font-size:11px;color:var(--muted)">${MOTIVO[l.cod]||'Regra de min 2 por turno'}</td>
    </tr>`;
  });
}

// ─── VENDAS ──────────────────────────────────────────────────────────────────
function renderVendas(){
  const tb=document.getElementById('tbVendas');
  const COR={MANHÃ:'#065F46',TARDE:'#1D4ED8',NOITE:'#92400E'};
  const BG={MANHÃ:'#D1FAE5',TARDE:'#DBEAFE',NOITE:'#FEF3C7'};
  LOJAS.forEach(l=>{
    const f=FOLGAS_REC[String(l.cod)];
    const t=TURNOS_REC[String(l.cod)];
    if(!f||!t)return;
    const bar=`<div style="display:flex;height:8px;border-radius:3px;overflow:hidden;margin-top:3px;gap:1px">
      <div style="width:${t.m}%;background:#065F46" title="Manhã ${t.m}%"></div>
      <div style="width:${t.t}%;background:#1D4ED8" title="Tarde ${t.t}%"></div>
      <div style="width:${t.n}%;background:#92400E" title="Noite ${t.n}%"></div>
    </div>`;
    tb.innerHTML+=`<tr>
      <td style="font-weight:800">${l.nome}</td>
      <td><span class="sp sp-${l.sup}">${l.sup}</span></td>
      <td><span class="sp" style="background:var(--verde-bg);color:var(--verde)">${f.f1}</span></td>
      <td><span class="sp" style="background:var(--verde-bg);color:var(--verde)">${f.f2||'—'}</span></td>
      <td><span class="sp" style="background:${BG[t.f]};color:${COR[t.f]}">${t.f}</span></td>
      <td class="tn" style="color:#065F46">${t.m}%</td>
      <td class="tn" style="color:#1D4ED8">${t.t}%</td>
      <td class="tn" style="color:#92400E">${t.n}%</td>
    </tr>`;
  });
}

// ─── INIT ─────────────────────────────────────────────────────────────────────
queueMicrotask(()=>{
  renderEscalas();
  renderSup();
  renderFin();
  renderAumentos();
  renderVendas();
});

// ── ANÁLISE DE VENDAS ─────────────────────────────────────────────────────
function renderVendas(){
  const c=document.getElementById('vendas-content');
  if(!c) return;
  const VD=window.VENDAS_DATA;
  if(!VD){c.innerHTML='<p>Sem dados</p>';return;}

  const DIAS=['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
  const LMAP={19837:'CARREFOUR RJ',19939:'SÃO GONÇALO SH.',20739:'SHOP MADUREIRA',
               21478:'CARREFOUR MG',21480:'ALAMEDA',23317:'BARROSO',23452:'CARANGOLA'};
  const CORES=['#1A4A8A','#2E86AB','#A23B72','#F18F01','#C73E1D','#3B1F2B','#44BBA4'];

  let h='';

  // ── Resumo geral ──
  let totCupons=0,totVendas=0,totAtivos=0;
  Object.values(VD.totais).forEach(t=>{totCupons+=t.cupons;totVendas+=t.vendas;totAtivos+=t.colab_ativos;});
  h+=`<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px">
    <div class="kpi"><div class="kl">Período</div><div class="kv" style="font-size:13px">${VD.periodo.inicio} → ${VD.periodo.fim}</div></div>
    <div class="kpi"><div class="kl">Cupons totais</div><div class="kv">${totCupons.toLocaleString('pt-BR')}</div></div>
    <div class="kpi"><div class="kl">Vendas brutas</div><div class="kv">R$ ${(totVendas/1e6).toFixed(2)}M</div></div>
    <div class="kpi"><div class="kl">Colaboradores ativos</div><div class="kv">${totAtivos}</div></div>
    <div class="kpi"><div class="kl">Lojas com dados</div><div class="kv">${Object.keys(VD.totais).length} de ${catalogo.length}</div></div>
  </div>`;

  // ── Por loja ──
  Object.entries(VD.totais).forEach(([sid,t],li)=>{
    const nome=LMAP[sid]||sid;
    const cor=CORES[li%CORES.length];
    const colabs=VD.colaboradores[sid]||[];
    const mensal=VD.mensal[sid]||[];
    const cupHora=VD.cupons_hora[sid]||{};
    const cupDia=VD.cupons_dia[sid]||{};

    // Melhor hora e dia
    const mHora=Object.entries(cupHora).sort((a,b)=>b[1]-a[1])[0];
    const mDia=Object.entries(cupDia).sort((a,b)=>b[1]-a[1])[0];
    const piorDia=Object.entries(cupDia).sort((a,b)=>a[1]-b[1])[0];

    h+=`<div class="esc-wrap" style="margin-bottom:16px">
      <div class="esc-hdr" style="background:${cor}">
        <span style="font-weight:900;font-size:15px">${nome}</span>
        <div class="tags">
          <span class="esc-tag">${t.colab_ativos} ativos / ${t.colab_total} histórico</span>
          <span class="esc-tag">R$ ${(t.vendas/1e3).toFixed(0)}k em ${t.dias} dias</span>
          <span class="esc-tag">🎫 TM R$ ${t.ticket_medio}</span>
        </div>
      </div>
      <div style="padding:14px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px">

        <!-- KPIs linha -->
        <div style="grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap">
          <div class="kpi" style="flex:1"><div class="kl">Cupons/dia médio</div><div class="kv" style="font-size:16px">${(t.cupons/t.dias).toFixed(0)}</div></div>
          <div class="kpi" style="flex:1"><div class="kl">Melhor hora</div><div class="kv" style="font-size:16px">${mHora?mHora[0]+'h':'—'}</div></div>
          <div class="kpi" style="flex:1"><div class="kl">Melhor dia</div><div class="kv" style="font-size:16px">${mDia?mDia[0]:'—'}</div></div>
          <div class="kpi" style="flex:1"><div class="kl">Dia mais fraco</div><div class="kv" style="font-size:16px;color:#C0392B">${piorDia?piorDia[0]:'—'}</div></div>
          <div class="kpi" style="flex:1"><div class="kl">Unidades vendidas</div><div class="kv" style="font-size:16px">${t.unidades.toLocaleString('pt-BR')}</div></div>
        </div>

        <!-- Distribuição por hora -->
        <div style="grid-column:1/2">
          <div style="font-weight:700;font-size:11px;color:#666;margin-bottom:6px">CUPONS POR HORA</div>
          ${(()=>{
            const horas=Object.entries(cupHora).sort((a,b)=>+a[0]-+b[0]);
            const maxH=Math.max(...horas.map(h=>h[1]));
            return horas.map(([h,v])=>{
              const pct=Math.round(v/maxH*100);
              const destaque=h===mHora?.[0]?'background:#1A4A8A;color:#fff':'background:#E8F0FE;color:#333';
              return `<div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;font-size:10px">
                <span style="width:24px;text-align:right">${h}h</span>
                <div style="flex:1;height:14px;${destaque};border-radius:2px;width:${pct}%;min-width:4px"></div>
                <span style="width:36px">${v.toLocaleString('pt-BR')}</span>
              </div>`;
            }).join('');
          })()}
        </div>

        <!-- Distribuição por dia -->
        <div style="grid-column:2/3">
          <div style="font-weight:700;font-size:11px;color:#666;margin-bottom:6px">CUPONS POR DIA</div>
          ${(()=>{
            const ordem=['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
            const maxD=Math.max(...Object.values(cupDia));
            return ordem.map(d=>{
              const v=cupDia[d]||0;
              const pct=Math.round(v/maxD*100);
              const destaque=d===mDia?.[0]?'background:#1A4A8A;color:#fff':d===piorDia?.[0]?'background:#FDECEA;color:#C0392B':'background:#E8F0FE;color:#333';
              return `<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;font-size:10px">
                <span style="width:28px">${d}</span>
                <div style="flex:1;height:16px;${destaque};border-radius:2px;width:${pct}%;min-width:4px"></div>
                <span style="width:40px">${v.toLocaleString('pt-BR')}</span>
              </div>`;
            }).join('');
          })()}
          <div style="margin-top:8px;font-size:10px;color:#666">
            💡 <strong>Folga recomendada:</strong> ${piorDia?piorDia[0]:'—'} (menor movimento)
          </div>
        </div>

        <!-- Top colaboradores ativos -->
        <div style="grid-column:3/4">
          <div style="font-weight:700;font-size:11px;color:#666;margin-bottom:6px">TOP COLABORADORES (ativos)</div>
          <table style="width:100%;font-size:10px;border-collapse:collapse">
            <thead><tr style="background:#F0F4FF">
              <th style="padding:3px 6px;text-align:left">Nome</th>
              <th style="padding:3px 6px;text-align:right">Vendas</th>
              <th style="padding:3px 6px;text-align:right">TM</th>
              <th style="padding:3px 6px;text-align:right">Cup/dia</th>
            </tr></thead><tbody>
            ${colabs.slice(0,5).map((c,i)=>`
              <tr style="${i%2?'':'background:#FAFBFD'}">
                <td style="padding:3px 6px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${c.nome}">${c.nome.split(' ').slice(0,2).join(' ')}</td>
                <td style="padding:3px 6px;text-align:right;font-weight:700">R$ ${(c.vendas/1e3).toFixed(0)}k</td>
                <td style="padding:3px 6px;text-align:right">R$ ${c.ticket_medio}</td>
                <td style="padding:3px 6px;text-align:right">${c.cupons_por_dia}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <!-- Evolução mensal -->
        <div style="grid-column:1/-1">
          <div style="font-weight:700;font-size:11px;color:#666;margin-bottom:6px">EVOLUÇÃO MENSAL — CUPONS</div>
          <div style="display:flex;align-items:flex-end;gap:4px;height:50px">
            ${(()=>{
              if(!mensal.length) return '—';
              const maxM=Math.max(...mensal.map(m=>m.cupons));
              return mensal.map(m=>{
                const h=Math.round(m.cupons/maxM*46)+4;
                return `<div title="${m.mes}: ${m.cupons.toLocaleString('pt-BR')} cupons" style="flex:1;height:${h}px;background:${cor};opacity:.8;border-radius:2px 2px 0 0;min-width:8px"></div>`;
              }).join('');
            })()}
          </div>
          <div style="display:flex;gap:4px;margin-top:2px">
            ${mensal.map(m=>`<div style="flex:1;font-size:8px;color:#999;text-align:center;min-width:8px">${m.mes.slice(5)}</div>`).join('')}
          </div>
        </div>

      </div>
    </div>`;
  });

  c.innerHTML=h;
}

// Chamar quando o painel de vendas for ativado
const _origNav=window.nav;
window.nav=function(id){
  _origNav(id);
  if(id===4) setTimeout(renderVendas,50);
};

// ── ANÁLISE DE ERROS DA ESCALA ───────────────────────────────────────────
function renderAnalise(){
  const c=document.getElementById('analise-content');
  if(!c||!window.ANALISE_ESCALA) return;
  const AN=window.ANALISE_ESCALA;

  const DIAS_ORD=['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
  const COR_ERR='#C0392B'; const COR_OK='#1E7E34'; const COR_WARN='#D4750A';

  let h='';

  // ── Cabeçalho resumo ──
  let totalErros=0, totalLojas=Object.keys(AN).length;
  Object.values(AN).forEach(a=>{ totalErros+=a.erros.length; });

  h+=`<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px">
    <div class="kpi"><div class="kl">Lojas analisadas</div><div class="kv">${totalLojas}</div><div class="ks">com dados reais</div></div>
    <div class="kpi"><div class="kl">Erros de cobertura</div><div class="kv warn">${totalErros}</div><div class="ks">horas sub-cobertas</div></div>
    <div class="kpi"><div class="kl">Metodologia</div><div class="kv" style="font-size:11px">Cupons/hora real vs turnos</div><div class="ks">≥8% do movimento = crítico</div></div>
  </div>`;

  // ── Por loja ──
  Object.entries(AN).forEach(([sid, a])=>{
    const semErro = a.erros.length===0;
    const hDist=a.h_dist; const cob=a.cobertura;
    const totalCup=a.total_cup;
    const allHoras=Object.keys(hDist).map(Number).sort((x,y)=>x-y);
    const maxCup=Math.max(...Object.values(hDist));

    // Calcular severidade: % do movimento sem cobertura adequada
    let cupSemCob=0;
    allHoras.forEach(h2=>{
      const pct=(hDist[h2]||0)/totalCup*100;
      const cobH=cob[h2]||0;
      if(pct>=8&&cobH<2) cupSemCob+=(hDist[h2]||0);
    });
    const pctSemCob=(cupSemCob/totalCup*100).toFixed(1);
    const severidade=pctSemCob>=30?'CRÍTICO':pctSemCob>=15?'ALTO':pctSemCob>=5?'MÉDIO':'OK';
    const corSev=pctSemCob>=30?COR_ERR:pctSemCob>=15?COR_WARN:pctSemCob>=5?'#F39C12':COR_OK;

    h+=`<div class="esc-wrap" style="margin-bottom:16px">
      <div class="esc-hdr" style="background:#1A4A8A">
        <span style="font-weight:900;font-size:15px">${a.nome}</span>
        <div class="tags">
          <span class="esc-tag" style="background:${corSev};color:#fff;font-weight:800">${severidade}: ${pctSemCob}% sem cobertura</span>
          <span class="esc-tag">${a.erros.length} hora(s) sub-cobertas</span>
          <span class="esc-tag">Pico: ${a.pico_hora}h (${a.pico_pct.toFixed(1)}%)</span>
          <span class="esc-tag">Dia forte: ${a.dia_forte} | Fraco: ${a.dia_fraco}</span>
        </div>
      </div>
      <div style="padding:14px">

        <!-- Tabela principal: horas x cobertura -->
        <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:11px;min-width:700px">
          <thead>
            <tr style="background:#F0F4FF">
              <th style="padding:6px 8px;text-align:left;width:160px">Métrica</th>
              ${allHoras.map(h2=>{
                const pct=(hDist[h2]||0)/totalCup*100;
                const isPico=h2===a.pico_hora;
                const isQuente=pct>=8;
                const bg=isPico?'#1A4A8A':isQuente?'#E8F4FD':'#F9F9F9';
                const col=isPico?'#fff':isQuente?'#1A4A8A':'#666';
                return `<th style="padding:6px 4px;text-align:center;background:${bg};color:${col};min-width:40px">${String(h2).padStart(2,'0')}h${isPico?'⭐':''}</th>`;
              }).join('')}
            </tr>
          </thead>
          <tbody>
            <!-- Linha 1: % do movimento -->
            <tr style="background:#fff">
              <td style="padding:5px 8px;font-weight:700;color:#444">% movimento real</td>
              ${allHoras.map(h2=>{
                const pct=(hDist[h2]||0)/totalCup*100;
                const bg=pct>=10?'#FDECEA':pct>=8?'#FEF9E7':pct<3?'#F5F5F5':'#F0FFF4';
                const col=pct>=10?COR_ERR:pct>=8?COR_WARN:pct<3?'#999':COR_OK;
                return `<td style="padding:5px 4px;text-align:center;background:${bg};color:${col};font-weight:700">${pct.toFixed(1)}%</td>`;
              }).join('')}
            </tr>
            <!-- Linha 2: barra visual do movimento -->
            <tr style="background:#FAFAFA">
              <td style="padding:4px 8px;color:#888;font-size:10px">volume (barras)</td>
              ${allHoras.map(h2=>{
                const v=hDist[h2]||0;
                const pct=(v/maxCup*100).toFixed(0);
                const pctMov=(v/totalCup*100);
                const bg=pctMov>=10?'#E74C3C':pctMov>=8?'#F39C12':'#3498DB';
                return `<td style="padding:2px 4px;text-align:center;vertical-align:bottom">
                  <div style="margin:0 auto;width:24px;height:${Math.max(4,Math.round(pct*0.36))}px;background:${bg};border-radius:2px 2px 0 0" title="${v.toLocaleString('pt-BR')} cupons"></div>
                </td>`;
              }).join('')}
            </tr>
            <!-- Linha 3: turnos que cobrem -->
            <tr style="background:#fff">
              <td style="padding:5px 8px;font-weight:700;color:#444">turnos cobrindo</td>
              ${allHoras.map(h2=>{
                const cobH=cob[h2]||0;
                const pct=(hDist[h2]||0)/totalCup*100;
                const erro=pct>=8&&cobH<2;
                const bg=erro?'#FDECEA':cobH>=2?'#F0FFF4':cobH===1?'#FEF9E7':'#F5F5F5';
                const col=erro?COR_ERR:cobH>=2?COR_OK:cobH===1?COR_WARN:'#CCC';
                const icon=erro?'❌':cobH>=2?'✅':cobH===1?'⚠️':'—';
                return `<td style="padding:5px 4px;text-align:center;background:${bg};color:${col};font-weight:700">${icon} ${cobH}</td>`;
              }).join('')}
            </tr>
            <!-- Linha 4: diagnóstico -->
            <tr style="background:#FAFAFA">
              <td style="padding:5px 8px;font-weight:700;color:#444">diagnóstico</td>
              ${allHoras.map(h2=>{
                const cobH=cob[h2]||0;
                const pct=(hDist[h2]||0)/totalCup*100;
                const erro=pct>=8&&cobH<2;
                const sobra=cobH>=2&&pct<3;
                const txt=erro?'sub-cob':sobra?'folga ok':cobH>=2?'ok':'inativo';
                const bg=erro?'#FDECEA':sobra?'#EAF7EA':cobH>=2?'#F0F4FF':'#F5F5F5';
                const col=erro?COR_ERR:sobra?COR_OK:cobH>=2?'#1A4A8A':'#CCC';
                return `<td style="padding:4px 2px;text-align:center;background:${bg};color:${col};font-size:9px;font-weight:600">${txt}</td>`;
              }).join('')}
            </tr>
          </tbody>
        </table>
        </div>

        <!-- Legenda + erros detalhados + recomendações -->
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:14px">

          <!-- Legenda -->
          <div>
            <div style="font-weight:700;font-size:11px;color:#666;margin-bottom:6px">LEGENDA</div>
            <div style="font-size:10px;line-height:1.8">
              <div>❌ <strong>sub-cob:</strong> hora quente com &lt;2 turnos</div>
              <div>⚠️ <strong>1 turno:</strong> hora com cobertura mínima</div>
              <div>✅ <strong>ok:</strong> ≥2 turnos no horário de pico</div>
              <div style="margin-top:4px">🔴 ≥10% movimento | 🟡 ≥8% | 🔵 &lt;8%</div>
            </div>
          </div>

          <!-- Erros -->
          <div>
            <div style="font-weight:700;font-size:11px;color:${COR_ERR};margin-bottom:6px">ERROS ENCONTRADOS</div>
            ${a.erros.length===0
              ? `<div style="font-size:10px;color:${COR_OK}">✅ Nenhum erro crítico de cobertura</div>`
              : a.erros.map(e=>`<div style="font-size:10px;color:${COR_ERR};margin-bottom:3px">❌ ${e}</div>`).join('')
            }
          </div>

          <!-- Recomendações -->
          <div>
            <div style="font-weight:700;font-size:11px;color:#1A4A8A;margin-bottom:6px">RECOMENDAÇÕES</div>
            <div style="font-size:10px;line-height:1.8">
              ${a.sugestoes.map(s=>`<div>💡 ${s}</div>`).join('')}
              <div>📅 Folga recomendada: <strong>${a.dia_fraco}</strong> (${(a.d_pct[a.dia_fraco]||0).toFixed(1)}% mvto)</div>
              <div>📅 Reforço: <strong>${a.dia_forte}</strong> (${(a.d_pct[a.dia_forte]||0).toFixed(1)}% mvto)</div>
            </div>
          </div>

        </div>

        <!-- Distribuição por dia da semana -->
        <div style="margin-top:12px">
          <div style="font-weight:700;font-size:11px;color:#666;margin-bottom:6px">MOVIMENTO POR DIA DA SEMANA</div>
          <div style="display:flex;gap:6px">
            ${DIAS_ORD.map(d=>{
              const pct=a.d_pct[d]||0;
              const isFort=d===a.dia_forte; const isFraco=d===a.dia_fraco;
              const bg=isFort?'#1A4A8A':isFraco?'#FDECEA':'#E8F4FD';
              const col=isFort?'#fff':isFraco?COR_ERR:'#333';
              return `<div style="flex:1;text-align:center">
                <div style="font-size:9px;font-weight:700;color:${col};background:${bg};padding:3px;border-radius:3px 3px 0 0">${d}</div>
                <div style="height:${Math.max(4,Math.round(pct*3))}px;background:${bg};border:1px solid #ddd;border-top:none;border-radius:0 0 2px 2px"></div>
                <div style="font-size:9px;color:#666;margin-top:2px">${pct.toFixed(1)}%</div>
              </div>`;
            }).join('')}
          </div>
        </div>

      </div>
    </div>`;
  });

  c.innerHTML=h;
}

// Hook no nav
const _nav5=window.nav;
window.nav=function(id){
  _nav5(id);
  if(id===5) setTimeout(renderAnalise,50);
};

/* ═══════════ ENGINE PARAMÉTRICA 5×2 · 42h (v4 — seletores por loja) ═══════════ */
(function(){
  const JOR=2520, MAXDIA=600;                 // meta 42h/sem e teto 10h/dia (em minutos)
  const UTEIS=['SEG','TER','QUA','QUI'];       // únicos dias em que se pode folgar
  const ORDEM=['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
  const CLS=['cell-t1','cell-t2','cell-t3'];
  const toMin=s=>{const[h,m]=s.split(':').map(Number);return h*60+m;};
  const hhmm=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.round(m%60)).padStart(2,'0')}`;
  const dur=m=>{const h=Math.floor(m/60),x=Math.round(m%60);return `${h}h${x?String(x).padStart(2,'0')+'m':''}`;};

  const CFG={}, OVR={};   // CFG=quadro/horários por loja; OVR=edições manuais de célula
  function defaults(l){
    const t=TURNOS[l.cod]||{};
    const span=a=>a&&a.length?[Math.min(...a.map(x=>toMin(x[0]))),Math.max(...a.map(x=>toMin(x[1])))]:null;
    return {n:l.h5_40, wd:span(t.sem)||[540,1080], sat:span(t.sab)||[540,780],
            sun:(t.dom_hr?[toMin(t.dom_hr[0]),toMin(t.dom_hr[1])]:(l.dom?[540,1020]:null))};
  }
  function cfg(l){return CFG[l.cod]||(CFG[l.cod]=defaults(l));}

  // distribui as horas de 1 pessoa entre seus dias p/ fechar 42h (dias curtos = janela cheia; resto nos dias longos)
  function distHoras(dias,win){
    if(!dias.length)return{shifts:{},total:0};
    const media=JOR/dias.length, sh={}, longos=[]; let fixo=0;
    dias.forEach(d=>{const w=win[d]; if(w<=media){sh[d]=w;fixo+=w;}else longos.push(d);});
    let resto=JOR-fixo; const cap={}; longos.forEach(d=>cap[d]=Math.min(win[d],MAXDIA));
    let at=longos.slice(); const as={};
    while(at.length){const s=resto/at.length; let mud=false;
      at=at.filter(d=>{if(s>=cap[d]){as[d]=cap[d];resto-=cap[d];mud=true;return false;}return true;});
      if(!mud){at.forEach(d=>as[d]=resto/at.length);resto=0;break;}}
    longos.forEach(d=>sh[d]=as[d]!=null?as[d]:cap[d]);
    dias.forEach(d=>sh[d]=Math.round(sh[d]/5)*5);
    let tot=dias.reduce((a,d)=>a+sh[d],0), drift=JOR-tot;
    if(drift&&longos.length){const d=longos.slice().sort((a,b)=>(win[b]-sh[b])-(win[a]-sh[a]))[0];
      const nv=Math.max(0,Math.min(cap[d],sh[d]+drift)); tot+=nv-sh[d]; sh[d]=nv;}
    return{shifts:sh,total:tot};
  }

  // posiciona os turnos de 1 dia preenchendo sempre o horário menos coberto (garante abertura/fechamento e mínimo m)
  function placeDay(range,lens,m){
    const[O,C]=range,W=C-O,STEP=5,N=Math.ceil(W/STEP),cov=new Array(N).fill(0),pos=[];
    lens.map((L,i)=>i).sort((a,b)=>lens[b]-lens[a]).forEach(i=>{
      let L=Math.min(lens[i],W); let best=1e9,bs=0;
      for(let s=0;s<N;s++)if(cov[s]<best){best=cov[s];bs=s;}
      let st=bs*STEP; if(st+L>W)st=Math.max(0,W-L);
      const a=Math.floor(st/STEP),b=Math.min(N,Math.ceil((st+L)/STEP));
      for(let s=a;s<b;s++)cov[s]++; pos[i]={start:O+a*STEP,end:O+b*STEP};
    });
    let gap=-1; for(let s=0;s<N;s++)if(cov[s]<m){gap=O+s*STEP;break;}
    return{pos,min:N?Math.min(...cov):0,gap};
  }

  function assignFolgas(ids,k){
    const c={SEG:0,TER:0,QUA:0,QUI:0},r={};
    ids.forEach(id=>{const fs=[];for(let f=0;f<k;f++){const d=UTEIS.filter(x=>!fs.includes(x)).sort((a,b)=>c[a]-c[b])[0];if(!d)break;fs.push(d);c[d]++;}r[id]=fs;});
    return r;
  }
  function winFor(c,dom){const r={SEG:c.wd,TER:c.wd,QUA:c.wd,QUI:c.wd,SEX:c.wd}; if(c.sat)r.SAB=c.sat; if(dom&&c.sun)r.DOM=c.sun; return r;}
  const lenMap=w=>{const o={};for(const d in w)o[d]=w[d][1]-w[d][0];return o;};

  function processa(colabs,winR,m,T){
    const win=lenMap(winR), issues=[], trocas=[];
    colabs.forEach(co=>{const wd=ORDEM.filter(d=>co.work.has(d)); const r=distHoras(wd,win);
      co.shifts=r.shifts; co.total=r.total; if(r.total<JOR-1)co.deficit=JOR-r.total; co.place={}; co.tier={}; co.swap={};});
    ORDEM.forEach(d=>{ if(!winR[d])return; const ws=colabs.filter(co=>co.work.has(d));
      if(ws.length<m)issues.push(`${d}: apenas ${ws.length} pessoa(s) escalada(s) — o mínimo é ${m} por turno.`);
      if(!ws.length)return;
      const O=winR[d][0], C=winR[d][1], W=C-O, STEP=5, N=Math.max(1,Math.ceil(W/STEP)), cov=new Array(N).fill(0);
      // turno do dia = turno fixo da pessoa; só troca pontualmente se faltar gente na abertura/fechamento
      // turno do dia: o da pessoa; a gerente faz T1 de SEG a QUA e T2 de QUI a SÁB
      const dr={}; ws.forEach(co=>dr[co.id]=(co.ger&&T>1&&['QUI','SEX','SAB'].includes(d))?T-1:Math.min(co.rank||0,T-1));
      const escalonado=T>1 && ws.some(co=>Math.min(co.shifts[d],W)<W);   // dia longo: abertura e fechamento são turnos distintos
      const semGente=escalonado && ws.length>=m && ws.length<T*m;
      if(semGente) issues.push(`${d}: só ${ws.length} pessoa(s) trabalhando — com ${T} turnos e mínimo ${m} em cada (abertura e fechamento) são necessárias ${T*m}.`);
      if(escalonado && !semGente){
        for(let it=0; it<ws.length; it++){
          const cnt=new Array(T).fill(0); ws.forEach(co=>cnt[dr[co.id]]++);
          const falta=cnt.findIndex(x=>x<m); if(falta<0)break;
          let sobra=-1; cnt.forEach((x,i)=>{ if(x>m && (sobra<0||x>cnt[sobra])) sobra=i; }); if(sobra<0)break;
          const cand=ws.filter(co=>dr[co.id]===sobra&&!co.ger).sort((a,b)=>b.id-a.id)[0]; if(!cand)break;   // a gerente nunca é trocada
          dr[cand.id]=falta; cand.swap[d]=true; trocas.push(`${cand.ger?'G':'C'+cand.id} na ${d} (T${sobra+1}→T${falta+1})`);
        }
      }
      ws.forEach(co=>{ const L=Math.min(co.shifts[d],W), r=dr[co.id];
        let st=(T<=1||r===0)?O : r>=T-1 ? C-L : O+Math.round(r*(W-L)/(T-1));
        st=Math.max(O,Math.min(st,C-L));
        co.place[d]={start:st,end:st+L}; co.tier[d]=Math.min(2,r);
        const a=Math.floor((st-O)/STEP), b=Math.min(N,Math.ceil((st+L-O)/STEP)); for(let s=a;s<b;s++)cov[s]++;
      });
      let gap=-1; for(let s=0;s<N;s++)if(cov[s]<m){gap=O+s*STEP;break;}
      if(!semGente && Math.min(...cov)<m){
        if(gap===O)issues.push(`${d}: a loja abriria às ${hhmm(O)} com menos de ${m} pessoa(s).`);
        else if(gap>=C-5)issues.push(`${d}: a loja fecharia às ${hhmm(C)} com menos de ${m} pessoa(s).`);
        else issues.push(`${d}: a cobertura cai abaixo de ${m} por volta das ${hhmm(gap)}.`);}
    });
    if(trocas.length) issues.push({warn:true,txt:`Troca pontual de turno (⇄), só para manter ${m} na abertura e ${m} no fechamento: ${trocas.join(', ')}.`});
    const defs=colabs.filter(c=>c.deficit);
    if(defs.length){const mx=Math.max(...defs.map(c=>c.deficit));
      issues.push({warn:true,txt:`${defs.length} colaborador(es) não fecham 42h (faltam até ${dur(mx)}). As janelas dos dias trabalhados são curtas — amplie o horário de Seg–Sex ou do sábado para fechar 42h.`});}
    const d5=colabs.filter(c=>c.work.size!==5);
    if(d5.length) issues.push({warn:true,txt:`${d5.length} colaborador(es) com nº de dias ≠ 5 (edição manual): ${d5.map(c=>(c.ger?'G':'C'+c.id)+' ('+c.work.size+'d)').join(', ')}. O padrão 5×2 são 5 dias de trabalho.`});
    return issues;
  }

  function montar(l){
    const c=cfg(l), m=c.n>4?2:1, ids=Array.from({length:c.n},(_,i)=>i+1);
    const bad=[]; const chk=(r,nm)=>{if(r&&(!r.every(Number.isFinite)||r[1]<=r[0]))bad.push(nm);};
    chk(c.wd,'Seg–Sex'); if(c.sat)chk(c.sat,'Sábado'); if(c.sun)chk(c.sun,'Domingo');
    if(c.n<1)return{err:['Quadro inválido: informe ao menos 1 colaborador.'],weeks:[]};
    if(bad.length)return{err:[`Horário inválido em ${bad.join(', ')}: o fechamento precisa ser depois da abertura.`],weeks:[]};

    const Wwd=c.wd[1]-c.wd[0];
    const T = (Wwd<=510 || c.n<4)?1:2;  // 2 turnos fixos (abertura/fechamento); 1 em janela curta ou quadro pequeno
    const rankOf=id=>Math.min(T-1,Math.floor((id-1)*T/c.n));   // turno fixo pela posição na lista: início = T1, fim = T2
    // folgas equilibradas: mesmo nº de pessoas em cada dia útil e, dentro disso, espalhadas por turno
    const folgasEq=people=>{ const rc={}, gc={SEG:0,TER:0,QUA:0,QUI:0}, res={};
      if(T>1){ rc[0]={SEG:0,TER:0,QUA:0,QUI:1}; rc[T-1]={SEG:0,TER:0,QUA:0,QUI:-1}; }   // na quinta a gerente sai do T1 e vai p/ o T2
      people.slice().sort((a,b)=>b.nf-a.nf||a.id-b.id).forEach(p=>{ const c2=rc[p.rank]||(rc[p.rank]={SEG:0,TER:0,QUA:0,QUI:0}), fs=[];
        for(let k=0;k<p.nf;k++){ const d=UTEIS.filter(x=>!fs.includes(x)).sort((a,b)=>(gc[a]-gc[b])||(c2[a]-c2[b])||(UTEIS.indexOf(a)-UTEIS.indexOf(b)))[0];
          if(!d)break; fs.push(d); c2[d]++; gc[d]++; }
        res[p.id]=fs; });
      return res; };
    // qualidade de uma semana: sobra de gente p/ os turnos em cada dia útil, sobra por turno e diferença entre os dias
    const avaliar=fol=>{ let cap=1e9, rk=1e9; const tot=[];
      UTEIS.forEach(d=>{ const pr=new Array(T).fill(0); ids.forEach(id=>{ if(!(fol[id]||[]).includes(d)) pr[(id===1&&T>1&&d==='QUI')?T-1:rankOf(id)]++; });
        const t=pr.reduce((a,b)=>a+b,0); tot.push(t); cap=Math.min(cap,t-T*m); rk=Math.min(rk,Math.min(...pr)-m); });
      return {cap,rk,spread:Math.max(...tot)-Math.min(...tot)}; };
    const build=(ws,fol)=>ids.map(id=>{ const base=['SEX','SAB']; if(ws.has(id))base.push('DOM');
      UTEIS.forEach(d=>{if(!(fol[id]||[]).includes(d))base.push(d);}); return{id,ger:id===1,rank:rankOf(id),work:new Set(base)}; });
    const weeks=[];
    const aplicarOvr=(colabs,idx,winR)=>colabs.forEach(co=>ORDEM.forEach(d=>{
      const v=OVR[`${l.cod}|${idx}|${co.id}|${d}`]; if(!v)return;
      if(v==='trab'){ if(winR[d]) co.work.add(d); } else co.work.delete(d);
    }));
    const addWeek=(label,colabs,winR)=>{ const idx=weeks.length; aplicarOvr(colabs,idx,winR); weeks.push({label,colabs,winR,cod:l.cod,idx,issues:processa(colabs,winR,m,T)}); };
    if(c.sun){ // loja abre DOM → domingos intercalados p/ todos (gerente inclusive); a gerente entra no domingo com menos consultoras
      const consult=ids.filter(i=>i!==1), k=consult.length, half=Math.ceil(k/2);
      const semana=(S,comG)=>{ const ws=new Set(comG?[1,...S]:S); const fol=folgasEq(ids.map(id=>({id,rank:rankOf(id),nf:ws.has(id)?2:1}))); return {ws,fol,ev:avaliar(fol)}; };
      const balDom=(S,comG)=>{ const cnt=new Array(T).fill(0); (comG?[1,...S]:S).forEach(id=>cnt[rankOf(id)]++); return Math.max(...cnt)-Math.min(...cnt); };
      const cmp=(a,b)=>{ for(let i=0;i<a.length;i++){ if(a[i]!==b[i]) return a[i]-b[i]; } return 0; };
      let best=null;
      // A fica com a metade maior (ou igual) das consultoras; a gerente entra em B, o domingo com menos consultoras
      const testar=A=>{ const As=new Set(A), B=consult.filter(x=>!As.has(x)), w1=semana(A,false), w2=semana(B,true);
        const sc=[Math.min(w1.ev.cap,w2.ev.cap), Math.min(w1.ev.rk,w2.ev.rk), -(w1.ev.spread+w2.ev.spread), -(balDom(A,false)+balDom(B,true))];
        if(!best||cmp(sc,best.sc)>0) best={sc,A,B,w1,w2}; };
      const ord=consult.slice().sort((a,b)=>rankOf(a)-rankOf(b)||a-b);
      testar(ord.filter((_,i)=>i%2===0));                 // divisão alternada por turno (ponto de partida)
      if(k<=12){ const pc=x=>{let q=0;while(x){x&=x-1;q++;}return q;};   // testa todas as divisões ao meio e fica com a mais equilibrada
        for(let mask=0;mask<(1<<k);mask++){ if(pc(mask)===half) testar(consult.filter((_,i)=>mask&(1<<i))); } }
      addWeek(`SEM. 1 — Domingo: ${best.A.length} consultora(s) · ${best.A.length} pessoa(s)`,build(best.w1.ws,best.w1.fol),winFor(c,true));
      addWeek(`SEM. 2 — Domingo: gerente + ${best.B.length} consultora(s) · ${best.B.length+1} pessoa(s)`,build(best.w2.ws,best.w2.fol),winFor(c,true));
      if(T>1 && best.sc[0]<0){ // explica por que os domingos intercalados não fecham com este quadro
        const wsN=q=>Math.ceil(q/2), minDia=q=>Math.floor((3*q-wsN(q))/4);
        let need=c.n; while(need<30 && minDia(need)<T*(need>4?2:1)) need++;
        if(need>c.n) weeks[0].issues.unshift(`Por que não fecha: com os domingos intercalados, quem trabalha no domingo folga 2 dias na semana — com ${c.n} colaboradores sobram só ${minDia(c.n)} pessoa(s) em alguns dias úteis, mas ${T} turnos com mínimo ${m} em cada (abertura e fechamento) pedem ${T*m}. Com ${need} colaboradores a escala fecha.`);
      }
    } else { // loja fecha DOM → 1 semana
      const open=['SEG','TER','QUA','QUI','SEX']; if(c.sat)open.push('SAB');
      const fol=folgasEq(ids.map(id=>({id,rank:rankOf(id),nf:c.sat?1:0})));
      const colabs=ids.map(id=>({id,ger:id===1,rank:rankOf(id),work:new Set(open.filter(d=>!(fol[id]||[]).includes(d)))}));
      addWeek(null,colabs,winFor(c,false));
    }
    return{err:[],weeks};
  }

  function cellHTML(co,d,winR,cod,wk){
    if(!winR[d])return `<td><span class="cell-fech">Fechado</span></td>`;
    const mk=OVR[`${cod}|${wk}|${co.id}|${d}`]?'<span class="ovr-mk">✎</span>':'';
    const attr=`class="cell-edit" data-editavel data-cod="${cod}" data-wk="${wk}" data-cid="${co.id}" data-dia="${d}"`;
    if(!co.work.has(d))return `<td ${attr} data-estado="folga" title="Clique para marcar como TRABALHO"><span class="cell-folga">Folga${mk}</span></td>`;
    const p=co.place[d],t=co.tier[d]||0;
    return `<td ${attr} data-estado="trab" title="Clique para marcar como FOLGA"><span class="${CLS[t]}"><span class="cell-lbl">T${t+1}${co.swap&&co.swap[d]?'<span class="swap-mk" title="Troca pontual de turno, só para garantir a cobertura">⇄</span>':''}${mk}</span><span class="cell-hr">${hhmm(p.start)}-${hhmm(p.end)}</span></span></td>`;
  }
  function tabela(w){
    let h='';
    if(w.label)h+=`<div style="padding:5px 14px;background:rgba(26,74,138,.06);font-size:10px;font-weight:800;color:var(--azul)">📅 ${w.label}</div>`;
    h+=`<div class="esc-table"><table><thead><tr><th class="th-col">Colab.</th>`;
    ORDEM.forEach(d=>{const cls=d==='SAB'?'th-sab':d==='DOM'?'th-dom':d==='SEX'?'th-sex':'th-seg';h+=`<th class="${cls}">${d}</th>`;});
    h+=`<th style="background:#1A4A8A;color:#fff;text-align:center;white-space:nowrap">⏱ Carga</th></tr></thead><tbody>`;
    w.colabs.forEach(co=>{
      h+=`<tr style="${co.id%2?'':'background:#FAFBFD'}"><td class="td-col">${co.ger?'<span class="cell-G">G</span>':'C'+co.id}</td>`;
      ORDEM.forEach(d=>h+=cellHTML(co,d,w.winR,w.cod,w.idx));
      const cor=Math.abs(co.total-JOR)<=1?'#1E7E34':co.total<JOR?'#D4750A':'#C0392B';
      const tt=co.total<JOR?`title="Faltam ${dur(JOR-co.total)} para 42h"`:co.total>JOR?`title="${dur(co.total-JOR)} acima de 42h"`:'title="Fecha 42h"';
      h+=`<td ${tt} style="text-align:center;font-weight:800;background:#F0F4FF;color:${cor};white-space:nowrap">${dur(co.total)}</td></tr>`;
    });
    return h+`</tbody></table></div>`;
  }
  function controles(l){
    const c=cfg(l), tm=(r,i)=>r?hhmm(r[i]):(i?'13:00':'09:00');
    return `<div class="esc-cfg">
      <label>👥 Colaboradores <input type="number" min="1" max="30" value="${c.n}" data-k="n"></label>
      <label>🗓 Seg–Sex <input type="time" value="${tm(c.wd,0)}" data-k="wd0"> – <input type="time" value="${tm(c.wd,1)}" data-k="wd1"></label>
      <label><input type="checkbox" data-k="satOn" ${c.sat?'checked':''}> Sábado <input type="time" value="${tm(c.sat,0)}" data-k="sat0" ${c.sat?'':'disabled'}> – <input type="time" value="${tm(c.sat,1)}" data-k="sat1" ${c.sat?'':'disabled'}></label>
      <label><input type="checkbox" data-k="sunOn" ${c.sun?'checked':''}> Domingo <input type="time" value="${tm(c.sun,0)}" data-k="sun0" ${c.sun?'':'disabled'}> – <input type="time" value="${tm(c.sun,1)}" data-k="sun1" ${c.sun?'':'disabled'}></label>
      ${Object.keys(OVR).some(k=>k.startsWith(l.cod+'|'))?`<button type="button" class="esc-limpar" data-limpar="${l.cod}" title="Remover as edições manuais desta loja">↺ Limpar edições</button>`:''}
    </div>`;
  }
  function readCfg(cod,wrap){
    const g=k=>wrap.querySelector(`[data-k="${k}"]`), c=CFG[cod];
    c.n=Math.max(1,Math.min(30,parseInt(g('n').value||'1',10)||1));
    c.wd=[toMin(g('wd0').value),toMin(g('wd1').value)];
    c.sat=g('satOn').checked?[toMin(g('sat0').value),toMin(g('sat1').value)]:null;
    c.sun=g('sunOn').checked?[toMin(g('sun0').value),toMin(g('sun1').value)]:null;  }

  function renderEscalas(){
    const sup=(document.getElementById('selSup')||{}).value||'';
    const cont=document.getElementById('cEscalas'); if(!cont)return;
    const lojas=sup?LOJAS.filter(l=>l.sup===sup):LOJAS;
    let H=`<div class="alert al-b" style="margin-bottom:12px"><span class="ico">🛠️</span><div class="txt"><strong>Escala automática:</strong> ajuste o <strong>quadro</strong> e os <strong>horários</strong> (Seg–Sex, Sábado, Domingo) de cada loja — a escala 5×2 se refaz respeitando as regras (folga só Seg–Qui, nunca na sexta/sábado, mínimo 2 por turno quando há mais de 4, <strong>domingos intercalados</strong> para todos — a gerente trabalha um domingo sim, outro não, sempre no domingo com menos consultoras —, folgas equilibradas por dia e por turno, cada pessoa no <strong>mesmo turno</strong> e a <strong>gerente no T1 de Seg a Qua e no T2 de Qui a Sáb</strong> — o ⇄ marca uma troca pontual feita só para garantir a cobertura) e mirando <strong>42h/semana</strong>. O <span class="cell-G" style="width:18px;height:18px;line-height:18px;font-size:11px;vertical-align:middle">G</span> é o gerente. Se algum dado inviabilizar a escala, o motivo aparece em vermelho.</div></div>`;
    lojas.forEach(l=>{
      const c=cfg(l), r=montar(l);
      H+=`<div class="esc-wrap" data-cod="${l.cod}"><div class="esc-hdr">
        <span style="font-weight:900">${l.nome}</span>
        <span class="sp sp-${l.sup}">${l.sup}</span>
        ${c.sun?'<span class="esc-tag">🌞 DOM</span>':''}
        <div class="tags"><span class="esc-tag">5X2 42H</span><span class="esc-tag">${c.n} colaboradores</span></div>
      </div>`;
      H+=controles(l);
      const covErrs=[], warns=[];
      r.weeks.forEach(w=>w.issues.forEach(it=>{ if(typeof it==='string'){if(!covErrs.includes(it))covErrs.push(it);} else if(!warns.includes(it.txt))warns.push(it.txt); }));
      if(r.err.length){
        H+=`<div class="esc-msg err"><strong>⛔ Não dá para montar a escala com esses dados:</strong>${r.err.map(e=>`<span>• ${e}</span>`).join('')}</div>`;
      } else {
        if(covErrs.length)H+=`<div class="esc-msg err"><strong>⚠️ A escala foi montada, mas estes pontos ferem as regras:</strong>${covErrs.map(e=>`<span>• ${e}</span>`).join('')}</div>`;
        if(warns.length)H+=`<div class="esc-msg warn"><strong>Atenção:</strong>${warns.map(e=>`<span>• ${e}</span>`).join('')}</div>`;
        r.weeks.forEach((w,i)=>{H+=tabela(w); if(i<r.weeks.length-1)H+=`<div style="height:1px;background:rgba(26,74,138,.15);margin:0 8px"></div>`;});
      }
      H+=`</div>`;
    });
    cont.innerHTML=H;
  }

  // ── Recálculo ao vivo de Resumo / Financeiro / Por Supervisora ──
  const SAL=3786, MESES=14.33, FAT=109e6;
  const fmt=n=>Math.round(n).toLocaleString('pt-BR');
  const sgn=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
  const money=v=>(v<0?'−':'')+'R$ '+fmt(Math.abs(v));
  const moneyK=v=>(v<0?'−':'+')+'R$'+(Math.abs(v)/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+'k';
  const nde=l=>{ const q=window.quadroMes&&window.quadroMes('2027-01',l.cod);   // quadro de jan/2027 da escala mês a mês
    return q!=null?q:((CFG[l.cod]||{}).n!=null?CFG[l.cod].n:l.h5_40); };
  const MOTIVO={21476:'2 turnos: mín 2 por turno exige +1',21478:'2 turnos: idem',21468:'3 turnos: mín 6/dia exige +1',21481:'3 turnos: idem',21484:'2 turnos: idem',21486:'2 turnos: idem',19836:'2 turnos: idem',19837:'2 turnos: idem',19939:'3 turnos: mín 6/dia',19985:'3 turnos: idem',20738:'2 turnos: idem',20782:'3 turnos: mín 6/dia',21070:'2 turnos: idem',24128:'2 turnos: idem',910595:'3 turnos: +2 necessários'};

  function totais(){
    let base=0,novo=0; const aum=[];
    LOJAS.forEach(l=>{const n=nde(l); base+=l.h6; novo+=n; if(n-l.h6>0)aum.push({l,n,d:n-l.h6});});
    const delta=novo-base;
    return{base,novo,delta,aum,pct:base?delta/base*100:0,
      custoMes:delta*SAL,custoAno:delta*SAL*MESES,
      folhaMes6:base*SAL,folhaMes5:novo*SAL,folhaAno6:base*SAL*MESES,folhaAno5:novo*SAL*MESES};
  }
  const setTxt=(id,v)=>{const e=document.getElementById(id); if(e)e.textContent=v;};

  function renderFinLive(){
    const cv=document.getElementById('chartFin'); if(!cv||typeof Chart==='undefined')return;
    const sups=['CANTIERI','LEIDI','DOUGLAS','MIRELE','ALINE'];
    const deltas=sups.map(s=>LOJAS.filter(l=>l.sup===s).reduce((a,l)=>a+(nde(l)-l.h6),0));
    Chart.getChart(cv)?.destroy();
    new Chart(cv,{type:'bar',data:{labels:sups,datasets:[{label:'Δ colaboradores',data:deltas,
      backgroundColor:['#DBEAFE','#EDE9FE','#FEF3C7','#D1FAE5','#FCE7F3'],
      borderColor:['#1D4ED8','#6D28D9','#92400E','#065F46','#9D174D'],borderWidth:2,borderRadius:6}]},
      options:{responsive:true,plugins:{legend:{display:false}},scales:{y:{ticks:{stepSize:1},grid:{color:'#EEF2FF'}},x:{grid:{display:false}}}}});
  }
  function renderSupLive(){
    const c=document.getElementById('cSup'); if(!c)return;
    const sups=['CANTIERI','LEIDI','DOUGLAS','MIRELE','ALINE']; let h='<div class="grid g2">';
    sups.forEach(s=>{
      const ls=LOJAS.filter(l=>l.sup===s), th6=ls.reduce((a,l)=>a+l.h6,0), th5=ls.reduce((a,l)=>a+nde(l),0), dd=th5-th6;
      h+=`<div class="card"><div class="card-hdr"><span class="sp sp-${s}" style="background:rgba(255,255,255,.2);color:#fff">${s}</span>
        <span style="margin-left:8px">${ls.length} lojas</span><div class="badge">${th6} → ${th5} (${sgn(dd)})</div></div>
        <div class="card-body" style="padding:0"><table><tr><th>Loja</th><th class="tn">6x1</th><th class="tn">5x2 42h</th><th class="tn">Δ</th></tr>`;
      ls.forEach(l=>{const n=nde(l),d=n-l.h6,cor=d>0?'color:var(--warn);font-weight:800':d<0?'color:var(--verde);font-weight:800':'color:var(--muted)';
        h+=`<tr><td style="font-weight:700">${l.nome}${l.gc?' <span style="font-size:9px;color:var(--muted)">Comp.</span>':''}</td><td class="tn">${l.h6}</td><td class="tn" style="${cor}">${n}</td><td class="tn" style="${cor}">${d===0?'—':sgn(d)}</td></tr>`;});
      h+=`</table></div></div>`;
    });
    c.innerHTML=h+'</div>';
  }
  function renderAumLive(t){
    const tb=document.getElementById('tbAumentos'); if(!tb)return;
    if(!t.aum.length){tb.innerHTML=`<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:12px">Nenhuma loja com aumento em relação à 6x1 no cenário atual.</td></tr>`;return;}
    tb.innerHTML=t.aum.map(a=>`<tr><td style="font-weight:800">${a.l.nome}</td><td><span class="sp sp-${a.l.sup}">${a.l.sup}</span></td>
      <td class="tn">${a.l.h6}</td><td class="tn" style="color:var(--warn);font-weight:900">${a.n}</td>
      <td class="tn" style="color:var(--warn);font-weight:900">+${a.d}</td>
      <td style="font-size:11px;color:var(--muted)">${MOTIVO[a.l.cod]||'Quadro definido nos seletores da aba Escalas'}</td></tr>`).join('');
  }
  function atualizaResumo(){
    const t=totais();
    setTxt('kpiEq6',t.base); setTxt('kpiEq5',t.novo); setTxt('kpiDelta',sgn(t.delta));
    setTxt('kpiImpacto', t.delta?moneyK(t.custoMes):'R$0');
    setTxt('cardEq6',t.base); setTxt('cardEq5',t.novo);
    setTxt('cardDeltaTag',`${sgn(t.delta)} pessoas (${t.pct>0?'+':''}${t.pct.toFixed(0)}%)`);
    setTxt('cardCustoMes',money(t.custoMes)); setTxt('cardCustoMesSub',`${sgn(t.delta)} × R$ 3.786`);
    setTxt('cardCustoAno',money(t.custoAno)); setTxt('cardCustoAnoSub',`${sgn(t.delta)} × R$ 3.786 × 14,33`);
    setTxt('finN6',t.base); setTxt('finFolhaMes6',money(t.folhaMes6)); setTxt('finFolhaAno6',money(t.folhaAno6));
    setTxt('finN5',t.novo); setTxt('finFolhaMes5',money(t.folhaMes5)); setTxt('finFolhaAno5',money(t.folhaAno5));
    setTxt('finDelta5', t.delta?`${moneyK(t.custoMes)}/mês`:'—');
    setTxt('ctxPct',`${t.pct>0?'+':''}${t.pct.toFixed(0)}%`);
    setTxt('ctxCustoAno',`${t.custoAno<0?'−':'+'}R$ ${fmt(Math.abs(t.custoAno))}/ano`);
    setTxt('ctxFatPct',`${(Math.abs(t.custoAno)/FAT*100).toFixed(1)}%`);
    const m1=t.aum.filter(a=>a.d===1).length, m2=t.aum.filter(a=>a.d>=2).length;
    setTxt('ctxContratacoes', t.delta>0?`${t.delta} contratações`:t.delta<0?`${Math.abs(t.delta)} posições a menos`:'Sem variação');
    setTxt('ctxContratacoesDet', t.aum.length?`${t.aum.length} loja(s) — ${m1} com +1${m2?` e ${m2} com +2 ou mais`:''}`:'nenhuma loja com aumento');
    renderSupLive(); renderFinLive(); renderAumLive(t);
  }

  // persistência local (quadro + horários + edições manuais)
  const LS_KEY='sfera_escala5x2_microsoft_'+perfil.uid;
  function salvar(){ try{ localStorage.setItem(LS_KEY, JSON.stringify({cfg:CFG,ovr:OVR})); }catch(e){} }
  function carregar(){ try{ const raw=localStorage.getItem(LS_KEY); if(!raw)return; const d=JSON.parse(raw)||{};
    if(d.cfg) Object.keys(d.cfg).forEach(k=>{ if(CFG[k]) CFG[k]=d.cfg[k]; });
    if(d.ovr) Object.entries(d.ovr).forEach(([key,value])=>{if(CFG[key.split('|')[0]]) OVR[key]=value;}); }catch(e){} }

  document.addEventListener('change',e=>{
    const t=e.target; if(!t.dataset||!t.dataset.k)return;
    const wrap=t.closest&&t.closest('.esc-wrap[data-cod]'); if(!wrap)return;
    readCfg(+wrap.dataset.cod,wrap); salvar(); renderEscalas(); atualizaResumo();
  });

  // clique na célula: alterna Folga ⇄ Trabalho (edição manual); botão limpa edições da loja
  document.addEventListener('click',e=>{
    const lim=e.target.closest&&e.target.closest('[data-limpar]');
    if(lim){ const cod=lim.dataset.limpar+'|'; Object.keys(OVR).forEach(k=>{if(k.startsWith(cod))delete OVR[k];}); salvar(); renderEscalas(); return; }
    const cell=e.target.closest&&e.target.closest('[data-editavel]');
    if(!cell)return;
    OVR[`${cell.dataset.cod}|${cell.dataset.wk}|${cell.dataset.cid}|${cell.dataset.dia}`]= cell.dataset.estado==='trab'?'folga':'trab';
    salvar(); renderEscalas();
  });

  LOJAS.forEach(l=>cfg(l));              // inicializa o quadro (padrão) de todas as lojas
  carregar();                            // restaura quadro/horários/edições salvos no navegador
  window.ESCALA_CFG=CFG;
  window.renderEscalas=renderEscalas;
  window.renderSup=atualizaResumo;        // sobrepõe os renders antigos p/ ler o quadro ao vivo
  window.renderFin=atualizaResumo;
  window.renderAumentos=atualizaResumo;
})();

/* ═══════════ ESCALA MÊS A MÊS — Dez/2026 e 2027 (cada mês com seu quadro; mesmas regras 5×2) ═══════════ */
(function(){
  const ORDEM=['DOM','SEG','TER','QUA','QUI','SEX','SAB'], UTEIS=['SEG','TER','QUA','QUI'], CLS=['cell-t1','cell-t2','cell-t3'];
  const DIA=504, MAXDIA=600, SEM_CHEIA=2520;   // 8h24 por dia trabalhado (42h ÷ 5), teto de 10h/dia, semana cheia 42h
  const MAX_DIA_EXT=720;   // com aumento de carga: até 12h no dia (8h + 2h banco de horas + 2h hora extra)
  const NOMES_MES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const toMin=s=>{const[h,m]=s.split(':').map(Number);return h*60+m;};
  const hhmm=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.round(m%60)).padStart(2,'0')}`;
  const dur=m=>{const h=Math.floor(m/60),x=Math.round(m%60);return `${h}h${x?String(x).padStart(2,'0')+'m':''}`;};
  const iso=dt=>`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
  const ddmm=dt=>`${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}`;
  const clone=o=>JSON.parse(JSON.stringify(o));
  const REF_DOM=Date.UTC(2026,10,29);   // domingo 29/11/2026 = semana "A" dos domingos intercalados
  // datas especiais: padrao 'fechado' = feriado nacional (loja fechada por padrão); 'definir' = horário a definir
  const ESPECIAIS={
    '2026-12-24':{nome:'Véspera de Natal',fer:false,padrao:'definir'},
    '2026-12-25':{nome:'Natal',fer:true,padrao:'definir'},
    '2026-12-31':{nome:'Véspera de Ano Novo',fer:false,padrao:'definir'},
    '2027-01-01':{nome:'Ano Novo',fer:true,padrao:'fechado'},
    '2027-02-08':{nome:'Carnaval',fer:false,padrao:'definir'},
    '2027-02-09':{nome:'Carnaval',fer:false,padrao:'definir'},
    '2027-03-26':{nome:'Sexta-feira Santa',fer:true,padrao:'fechado'},
    '2027-04-21':{nome:'Tiradentes',fer:true,padrao:'fechado'},
    '2027-05-01':{nome:'Dia do Trabalho',fer:true,padrao:'fechado'},
    '2027-05-27':{nome:'Corpus Christi',fer:false,padrao:'definir'},
    '2027-09-07':{nome:'Independência',fer:true,padrao:'fechado'},
    '2027-10-12':{nome:'N. Sra. Aparecida',fer:true,padrao:'fechado'},
    '2027-11-02':{nome:'Finados',fer:true,padrao:'fechado'},
    '2027-11-15':{nome:'Proclamação da República',fer:true,padrao:'fechado'},
    '2027-11-20':{nome:'Consciência Negra',fer:true,padrao:'fechado'},
    '2027-12-24':{nome:'Véspera de Natal',fer:false,padrao:'definir'},
    '2027-12-25':{nome:'Natal',fer:true,padrao:'fechado'},
    '2027-12-31':{nome:'Véspera de Ano Novo',fer:false,padrao:'definir'},
    '2028-01-01':{nome:'Ano Novo',fer:true,padrao:'fechado'}};
  const LOJAS_ESC=catalogo.map(item=>item.loja);
  const porCod={}; LOJAS_ESC.forEach(l=>porCod[l.cod]=l);
  const ST={dias:{},ovr:{},mcfg:{},ext:{},nomes:{},apoio:{},alm:{},mensal:{}};   // alm[cod]=minutos de almoço da loja (1h a 2h; padrão 1h)
  const almDe=(cod,mes=MES)=>{ const v=+metaMes(mes,cod).alm; return v>=60&&v<=120?v:60; };   // nomes[cod][id]='Ana'; apoio[cod]={nome,dias:{aaaa-mm-dd:[início,fim]}} — valem para todos os meses da loja
  const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));   // nomes digitados são texto, nunca HTML   // dias[cod][aaaa-mm-dd]={fechado,hr,def,mun}; ovr["mês|cod|domingo|colab|DIA"]; mcfg[mês][cod]={n,wd,sat,sun}; ext[mesma chave]=[início,fim] (aumento de carga)
  // ponto de partida de cada mês: o quadro/horário que a loja já tinha no painel
  function baseCfg(l){ const E=window.ESCALA_CFG||{};
    if(E[l.cod]) return clone(E[l.cod]);
    if(l.copia&&E[l.copia]) return clone(E[l.copia]);
    return clone(l.base); }
  // Dados antigos ficam intactos; cada mês recebe uma fotografia independente dos valores anteriores.
  const mesesVisiveis=()=>[...document.querySelectorAll('.sb-mes[data-mes]')].map(el=>el.dataset.mes);
  function prepararLoja(cod){
    const l=porCod[cod]; if(!l)return;
    const conhecidos=new Set([...mesesVisiveis(),...Object.keys(ST.mcfg)]);
    Object.keys(ST.ovr).forEach(k=>{if(k.split('|')[1]===String(cod)) conhecidos.add(k.split('|')[0]);});
    conhecidos.forEach(mes=>{
      const regs=ST.mensal[mes]||(ST.mensal[mes]={}); if(regs[cod])return;
      regs[cod]={cfg:clone((ST.mcfg[mes]||{})[cod]||baseCfg(l)),alm:ST.alm[cod]||60,
        dias:clone(ST.dias[cod]||{}),apoio:clone(ST.apoio[cod]||[]),ausencias:{},apoioPausas:{}};
    });
  }
  function metaMes(mes,cod){
    const regs=ST.mensal[mes]||(ST.mensal[mes]={});
    if(!regs[cod]){
      const anteriores=Object.keys(ST.mensal).filter(k=>k<mes&&ST.mensal[k][cod]).sort();
      const ant=anteriores.length?ST.mensal[anteriores.at(-1)][cod]:null;
      regs[cod]={cfg:clone((ST.mcfg[mes]||{})[cod]||(ant&&ant.cfg)||baseCfg(porCod[cod])),
        alm:ant?ant.alm:(ST.alm[cod]||60),dias:{},apoio:[],ausencias:{},apoioPausas:{}};
      if(ant&&ant.almApoio!=null)regs[cod].almApoio=ant.almApoio;
    }
    const r=regs[cod]; r.ausencias=r.ausencias||{}; r.apoioPausas=r.apoioPausas||{};
    return r;
  }
  const cfgMes=(mes,l)=>metaMes(mes,l.cod).cfg;
  const domDaData=k=>{const d=new Date(k+'T12:00:00');return iso(new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay(),12));};
  function metaSemana(mes,cod,dom){
    const r=metaMes(mes,cod), base={cfg:r.cfg,alm:r.alm,almApoio:r.almApoio};
    const anteriores=Object.keys(r.semanas||{}).filter(k=>k<=dom).sort();
    return anteriores.length?r.semanas[anteriores.at(-1)]:base;
  }
  const cfgSemana=(mes,l,dom)=>metaSemana(mes,l.cod,dom).cfg;
  const almSemana=(mes,cod,dom)=>{const v=+metaSemana(mes,cod,dom).alm;return v>=60&&v<=120?v:60;};
  function editarSemana(mes,cod,dom){
    const r=metaMes(mes,cod); r.semanas=r.semanas||{};
    const ds=semanasDoMes(mes).map(x=>iso(x[0]));
    if(!ds.includes(dom))throw new Error('Semana fora do mês');
    const faltantes=ds.filter(k=>!r.semanas[k]).map(k=>{const v=clone(metaSemana(mes,cod,k));delete v.replica;return [k,v];});
    faltantes.forEach(([k,v])=>{r.semanas[k]=v;});
    return r.semanas[dom];
  }
  function copiarSemanaAnterior(mes,cod,dom){
    const ds=semanasDoMes(mes).map(x=>iso(x[0])), i=ds.indexOf(dom);
    if(i<0)return;
    let ant;
    if(i>0)ant=metaSemana(mes,cod,ds[i-1]);
    else {const [a,m]=mes.split('-').map(Number),anterior=iso(new Date(a,m-2,1,12)).slice(0,7),ws=semanasDoMes(anterior);ant=ST.mensal[anterior]?.[cod]?metaSemana(anterior,cod,iso(ws.at(-1)[0])):metaSemana(mes,cod,dom);}
    const v=clone(ant), r=editarSemana(mes,cod,dom);
    r.cfg=clone(v.cfg);r.alm=v.alm;if(v.almApoio!=null)r.almApoio=v.almApoio;else delete r.almApoio;
  }
  // Uma réplica é uma fotografia independente no registro semanal versionado.
  // Sem réplica, as edições antigas continuam exatamente onde estavam.
  const ultimaReplica=new Map();
  function edicoesSemana(mes,cod,dom){
    const copia=metaMes(mes,cod).semanas?.[dom]?.replica;
    if(copia)return copia;
    const p=`${mes}|${cod}|${dom}|`, ret={ovr:{},ext:{}};
    for(const tipo of ['ovr','ext']) Object.entries(ST[tipo]).forEach(([k,v])=>{if(k.startsWith(p))ret[tipo][k.slice(p.length)]=clone(v);});
    return ret;
  }
  function edicaoCelula(tipo,key){
    const [mes,cod,dom,id,dia]=key.split('|'), replica=metaMes(mes,cod).semanas?.[dom]?.replica;
    return replica?replica[tipo]?.[`${id}|${dia}`]:ST[tipo][key];
  }
  function gravarCelula(tipo,key,valor){
    const [mes,cod,dom,id,dia]=key.split('|'), replica=metaMes(mes,cod).semanas?.[dom]?.replica;
    const alvo=replica?(replica[tipo]||(replica[tipo]={})):ST[tipo], k=replica?`${id}|${dia}`:key;
    if(valor===undefined)delete alvo[k];else alvo[k]=clone(valor);
  }
  function limparEdicoesSemana(mes,cod,dom){
    const replica=metaMes(mes,cod).semanas?.[dom]?.replica;
    if(replica){replica.ovr={};replica.ext={};return;}
    const p=`${mes}|${cod}|${dom}|`;[ST.ovr,ST.ext].forEach(o=>Object.keys(o).forEach(k=>{if(k.startsWith(p))delete o[k];}));
  }
  // A próxima semana é o próximo domingo cronológico; mês e loja permanecem isolados.
  function destinosReplica(mes,dom,modo){
    const semanas=semanasDoMes(mes), idx=semanas.findIndex(ds=>iso(ds[0])===dom);
    if(idx<0)return [];
    const item=(m,ds,i)=>({mes:m,dom:iso(ds[0]),dias:ds,indice:i});
    if(modo==='mes')return semanas.map((ds,i)=>item(mes,ds,i)).filter(x=>x.dom!==dom);
    if(modo==='restante')return semanas.slice(idx+1).map((ds,i)=>item(mes,ds,idx+1+i));
    if(idx+1<semanas.length)return [item(mes,semanas[idx+1],idx+1)];
    const dt=new Date(dom+'T12:00:00');dt.setDate(dt.getDate()+7);
    // A próxima semana é o próximo domingo cronológico, sem repetir a mesma data em dois meses.
    for(const novo of mesesVisiveis()){
      if(novo===mes)continue;
      const ns=semanasDoMes(novo), j=ns.findIndex(ds=>iso(ds[0])===iso(dt));
      if(j>=0)return [item(novo,ns[j],j)];
    }
    return [];
  }
  function copiarEscalaCompleta(mes,cod,dom,destinos){
    const loja=porCod[cod], ds=semanasDoMes(mes).find(x=>iso(x[0])===dom);
    if(!loja||!ds||!destinos.length)throw new Error('Semana ou destino inválido.');
    const src=montarSemana(mes,loja,ds,0,new Map()).weeks[0];
    if(!src)throw new Error('Corrija os horários da semana de origem antes de replicar.');
    const origem=metaMes(mes,cod), cab=clone(metaSemana(mes,cod,dom));delete cab.replica;
    const apoio=clone(apSlots(cod,mes)), pausas=clone(origem.apoioPausas||{});
    // A origem nunca é alterada. Cada destino recebe cópias próprias; datas especiais e
    // ausências ficam no calendário em que foram cadastradas, sem projetá-las a outras datas.
    for(const alvo of destinos){
      const m=alvo.mes,d=alvo.dom;
      if(m===mes&&d===dom)continue;
      const r=metaMes(m,cod), ed=clone(edicoesSemana(m,cod,d));
      const w=editarSemana(m,cod,d);
      w.cfg=clone(cab.cfg);w.alm=cab.alm;
      if(cab.almApoio!=null)w.almApoio=cab.almApoio;else delete w.almApoio;
      for(let i=0;i<7;i++){
        const dia=ORDEM[i], de=iso(ds[i]), para=iso(alvo.dias[i]);
        // Não replicar feriados, exceções de abertura/fechamento ou eventos datados.
        if(ESPECIAIS[de]||ESPECIAIS[para]||origem.dias?.[de]||r.dias?.[para])continue;
        for(const co of src.colabs){
          if(co.aus?.[dia]||ausenciaEm(m,cod,co.id,para))continue;
          const k=`${co.id}|${dia}`, p=co.place[dia], trab=!!p&&(co.work.has(dia)||co.xd?.has(dia));
          ed.ovr[k]=trab?'trab':'folga';
          if(trab)ed.ext[k]=[p.start,p.end];else delete ed.ext[k];
        }
        // Dias e pausas dos apoios são ajustáveis e remapeados para a data de destino.
        for(let ai=0;ai<3;ai++){
          const v=apoio[ai]?.dias?.[de], atual=apSlots(cod,m)[ai]?.dias?.[para];
          if(v===undefined&&atual===undefined)continue;
          const a=apSlotW(cod,ai,m), ad=a.dias||(a.dias={}), ap=(r.apoioPausas[ai]||(r.apoioPausas[ai]={}));
          if(v===undefined){delete ad[para];delete ap[para];}
          else{ad[para]=clone(v);if(pausas[ai]?.[de])ap[para]=clone(pausas[ai][de]);else delete ap[para];}
        }
      }
      w.replica={ovr:ed.ovr,ext:ed.ext};
    }
  }
  const diasMes=(cod,mes=MES)=>{const r=metaMes(mes,cod);return r.dias||(r.dias={});};
  const limiteMes=mes=>{const[a,m]=mes.split('-').map(Number);return [mes+'-01',iso(new Date(a,m,0,12))];};
  function ausenciaEm(mes,cod,id,data){return (metaMes(mes,cod).ausencias[id]||[]).find(a=>a.inicio<=data&&a.fim>=data)||null;}
  const nomeAusencia=a=>a.tipo==='ferias'?'Férias':'Banco de horas';
  function removerAusentes(mes,cod,wk){
    wk.colabs.forEach(co=>{
      co.aus={}; let desconto=0;
      wk.dias.forEach((dt,i)=>{
        const d=ORDEM[i], a=ausenciaEm(mes,cod,co.id,iso(dt)); if(!a)return;
        co.aus[d]=a; const p=co.place[d];
        if(p&&(co.work.has(d)||(co.xd&&co.xd.has(d)))){
          const L=p.end-p.start, orig=co.orig[d]||p, base=co.shifts[d]||0;
          co.total-=L; desconto+=base; co.extra-=(co.xd&&co.xd.has(d))?L:Math.max(0,L-(orig.end-orig.start));
          co.menos-=Math.max(0,(orig.end-orig.start)-L);
        }
        co.work.delete(d); if(co.xd)co.xd.delete(d); delete co.place[d];
      });
      co.alvo=Math.max(0,co.alvo-desconto); co.extra=Math.max(0,co.extra); co.menos=Math.max(0,co.menos);
      co.deficit=Math.max(0,co.alvo-co.total);
    });
    if(wk.colabs.some(co=>Object.keys(co.aus).length)){
      wk.issues=wk.issues.filter(it=>typeof it==='string'||!it.txt.includes('não fecham a meta da semana'));
      const defs=wk.colabs.filter(co=>co.deficit>1);
      if(defs.length)wk.issues.push({warn:true,txt:`${defs.length} colaborador(es) não fecham a meta da semana após descontar as ausências (faltam até ${dur(Math.max(...defs.map(co=>co.deficit)))}).`});
    }
    ORDEM.forEach(d=>{
      const aus=wk.colabs.filter(co=>co.aus[d]); const W=wk.full[d]||wk.extraR[d]||wk.winR[d]; if(!aus.length||!W)return;
      const presentes=wk.colabs.filter(co=>co.place[d]&&(co.work.has(d)||(co.xd&&co.xd.has(d))));
      const min=wk.cfg.n>4?2:1;
      const segs=presentes.map(co=>[co.place[d].start,co.place[d].end]).concat(wk.apo[d]||[]);
      const pontos=[...new Set([W[0],W[1],...segs.flat().filter(t=>t>W[0]&&t<W[1])])].sort((a,b)=>a-b);
      const gap=pontos.slice(0,-1).find(t=>segs.filter(H=>H[0]<=t&&H[1]>t).length<min);
      if(gap!=null)wk.issues.push(`${wk.lab[d]}: com ${aus.length} colaborador(es) em férias/banco de horas, a cobertura fica abaixo de ${min} às ${hhmm(gap)}. Ajuste os dias ou inclua apoio; os turnos cadastrados foram mantidos.`);
    });
  }
  window.quadroMes=(mes,cod)=>{ const l=porCod[cod]; return l?cfgMes(mes,l).n:null; };
  const baseDia=(c,d)=>d==='DOM'?c.sun:d==='SAB'?c.sat:c.wd;
  function diaEf(cod,k,mes=MES){ const o=diasMes(cod,mes)[k]; if(o) return o; const e=ESPECIAIS[k]; return (e&&e.padrao==='fechado')?{fechado:true,def:true}:null; }
  // semanas DOM→SÁB que cobrem o mês inteiro (podem começar/terminar em outro mês)
  function semanasDoMes(mes){ const [a,m]=mes.split('-').map(Number), ini=new Date(a,m-1,1,12), fim=new Date(a,m,0,12), ws=[];
    for(let s=new Date(a,m-1,1-ini.getDay(),12); s<=fim; s=new Date(s.getFullYear(),s.getMonth(),s.getDate()+7,12)){
      const dias=[]; for(let i=0;i<7;i++) dias.push(new Date(s.getFullYear(),s.getMonth(),s.getDate()+i,12)); ws.push(dias); }
    return ws; }
  const grupoA=dom=>Math.round((Date.UTC(dom.getFullYear(),dom.getMonth(),dom.getDate())-REF_DOM)/6048e5)%2===0;

  // distribui as horas da pessoa entre os dias trabalhados p/ fechar a meta da semana (igual à aba Escalas, com meta variável)
  function distHoras(dias,win,alvo){
    if(!dias.length)return{shifts:{},total:0};
    const media=alvo/dias.length, sh={}, longos=[]; let fixo=0;
    dias.forEach(d=>{const w=win[d]; if(w<=media){sh[d]=w;fixo+=w;}else longos.push(d);});
    let resto=Math.max(0,alvo-fixo); const cap={}; longos.forEach(d=>cap[d]=Math.min(win[d],MAXDIA));
    let at=longos.slice(); const as={};
    while(at.length){const s=resto/at.length; let mud=false;
      at=at.filter(d=>{if(s>=cap[d]){as[d]=cap[d];resto-=cap[d];mud=true;return false;}return true;});
      if(!mud){at.forEach(d=>as[d]=resto/at.length);resto=0;break;}}
    longos.forEach(d=>sh[d]=as[d]!=null?as[d]:cap[d]);
    dias.forEach(d=>sh[d]=Math.round(sh[d]/5)*5);
    let tot=dias.reduce((a,d)=>a+sh[d],0), drift=alvo-tot;
    if(drift&&longos.length){const d=longos.slice().sort((a,b)=>(win[b]-sh[b])-(win[a]-sh[a]))[0];
      const nv=Math.max(0,Math.min(cap[d],sh[d]+drift)); tot+=nv-sh[d]; sh[d]=nv;}
    return{shifts:sh,total:tot};
  }
  // folgas equilibradas entre os dias úteis abertos da semana, espalhadas por turno
  const folgasEq=(people,cand,T)=>{ const rc={}, gc={}, res={}; cand.forEach(d=>gc[d]=0);
    if(T>1){ rc[0]=Object.fromEntries(cand.map(d=>[d,d==='QUI'?1:0])); rc[T-1]=Object.fromEntries(cand.map(d=>[d,d==='QUI'?-1:0])); }   // na quinta a gerente sai do T1 e vai p/ o T2
    people.slice().sort((a,b)=>b.nf-a.nf||a.id-b.id).forEach(p=>{ const c2=rc[p.rank]||(rc[p.rank]=Object.fromEntries(cand.map(d=>[d,0]))), fs=[];
      for(let k=0;k<p.nf;k++){ const d=cand.filter(x=>!fs.includes(x)).sort((a,b)=>(gc[a]-gc[b])||(c2[a]-c2[b])||(UTEIS.indexOf(a)-UTEIS.indexOf(b)))[0];
        if(!d)break; fs.push(d); c2[d]++; gc[d]++; }
      res[p.id]=fs; });
    return res; };

  function processa(colabs,winR,m,T,lab,apo={}){   // apo[dia]=[[início,fim],…] dos Apoios (estoquista/ajudante, até 3): cada um conta +1 onde estiver
    const win={}; for(const d in winR) win[d]=winR[d][1]-winR[d][0];
    const issues=[], trocas=[];
    colabs.forEach(co=>{ const wd=ORDEM.filter(d=>co.work.has(d)&&winR[d]); const r=distHoras(wd,win,co.alvo);
      co.shifts=r.shifts; co.total=r.total; co.deficit=r.total<co.alvo-1?co.alvo-r.total:0; co.place={}; co.tier={}; co.swap={}; });
    ORDEM.forEach(d=>{ if(!winR[d])return; const ws=colabs.filter(co=>co.work.has(d)), As=apo[d]||[], nAp=contarApoios(As), maisAp=nAp?` + ${nAp} apoio`:'';
      if(ws.length+nAp<m) issues.push(`${lab[d]}: apenas ${ws.length} pessoa(s)${maisAp} escalada(s) — o mínimo é ${m} por turno.`);
      if(!ws.length)return;
      const O=winR[d][0], C=winR[d][1], W=C-O, STEP=5, N=Math.max(1,Math.ceil(W/STEP)), cov=new Array(N).fill(0);
      const apAbre=As.filter(A=>A[0]<=O).length, apFecha=As.filter(A=>A[1]>=C).length;   // cada apoio reforça a abertura e/ou o fechamento, pelo horário dele
      // turno do dia: o da pessoa; a gerente faz T1 de SEG a QUA e T2 de QUI a SÁB
      const dr={}; ws.forEach(co=>dr[co.id]=(co.ger&&T>1&&['QUI','SEX','SAB'].includes(d))?T-1:Math.min(co.rank||0,T-1));
      const escalonado=T>1 && ws.some(co=>Math.min(co.shifts[d]||0,W)<W);
      const efetivo=ws.length+(T>1?apAbre+apFecha:nAp);
      const semGente=escalonado && ws.length+nAp>=m && efetivo<T*m;
      if(semGente) issues.push(`${lab[d]}: só ${ws.length} pessoa(s)${maisAp} trabalhando — com ${T} turnos e mínimo ${m} em cada (abertura e fechamento) são necessárias ${T*m}.`);
      if(escalonado && !semGente){
        for(let it=0; it<ws.length; it++){
          const cnt=new Array(T).fill(0); ws.forEach(co=>cnt[dr[co.id]]++); cnt[0]+=apAbre; if(T>1)cnt[T-1]+=apFecha;
          const falta=cnt.findIndex(x=>x<m); if(falta<0)break;
          let sobra=-1; cnt.forEach((x,i)=>{ if(x>m && (sobra<0||x>cnt[sobra])) sobra=i; }); if(sobra<0)break;
          const cand=ws.filter(co=>dr[co.id]===sobra&&!co.ger).sort((a,b)=>b.id-a.id)[0]; if(!cand)break;   // a gerente nunca é trocada
          dr[cand.id]=falta; cand.swap[d]=true; trocas.push(`${cand.ger?'G':'C'+cand.id} na ${lab[d]} (T${sobra+1}→T${falta+1})`);
        }
      }
      ws.forEach(co=>{ const L=Math.min(co.shifts[d]||0,W), r=dr[co.id];
        let st=(T<=1||r===0)?O : r>=T-1 ? C-L : O+Math.round(r*(W-L)/(T-1));
        st=Math.max(O,Math.min(st,C-L));
        co.place[d]={start:st,end:st+L}; co.tier[d]=Math.min(2,r);
        const a=Math.floor((st-O)/STEP), b=Math.min(N,Math.ceil((st+L-O)/STEP)); for(let s=a;s<b;s++)cov[s]++;
      });
      As.forEach(A=>{ const a=Math.max(0,Math.floor((Math.max(A[0],O)-O)/STEP)), b=Math.min(N,Math.ceil((Math.min(A[1],C)-O)/STEP)); for(let s=a;s<b;s++)cov[s]++; });   // apoios na cobertura
      let gap=-1; for(let s=0;s<N;s++)if(cov[s]<m){gap=O+s*STEP;break;}
      if(!semGente && Math.min(...cov)<m){
        if(gap===O)issues.push(`${lab[d]}: a loja abriria às ${hhmm(O)} com menos de ${m} pessoa(s).`);
        else if(gap>=C-5)issues.push(`${lab[d]}: a loja fecharia às ${hhmm(C)} com menos de ${m} pessoa(s).`);
        else issues.push(`${lab[d]}: a cobertura cai abaixo de ${m} por volta das ${hhmm(gap)}.`);}
    });
    if(trocas.length) issues.push({warn:true,txt:`Troca pontual de turno (⇄), só para manter ${m} na abertura e ${m} no fechamento: ${trocas.join(', ')}.`});
    const defs=colabs.filter(c=>c.deficit);
    if(defs.length){const mx=Math.max(...defs.map(c=>c.deficit));
      issues.push({warn:true,txt:`${defs.length} colaborador(es) não fecham a meta da semana (faltam até ${dur(mx)}) — as janelas dos dias trabalhados são curtas.`});}
    const dd=colabs.filter(c=>c.work.size!==c.autoDias);
    if(dd.length) issues.push({warn:true,txt:`Edição manual: ${dd.map(c=>(c.ger?'G':'C'+c.id)+' com '+c.work.size+' dia(s), previsto '+c.autoDias).join(', ')}.`});
    return issues;
  }

  function montarSemana(mes,l,dias,w,domingoCache){
    const c=cfgSemana(mes,l,iso(dias[0])), mm=+mes.split('-')[1];
    const m=c.n>4?2:1, ids=Array.from({length:c.n},(_,i)=>i+1);
    const bad=[]; const chk=(r,nm)=>{if(r&&(!r.every(Number.isFinite)||r[1]<=r[0]))bad.push(nm);};
    chk(c.wd,'Seg–Sex'); if(c.sat)chk(c.sat,'Sábado'); if(c.sun)chk(c.sun,'Domingo');
    if(c.n<1) return {err:['Quadro inválido: informe ao menos 1 colaborador.'],weeks:[],c,mesIdx:mm-1};
    if(bad.length) return {err:[`Horário inválido em ${bad.join(', ')}: o fechamento precisa ser depois da abertura.`],weeks:[],c,mesIdx:mm-1};
    const Wwd=c.wd[1]-c.wd[0], T=(Wwd<=510||c.n<4)?1:2, rankOf=id=>Math.min(T-1,Math.floor((id-1)*T/c.n));   // início da lista = T1, fim = T2
    // divisão dos domingos intercalados — a mesma da aba Escalas (gerente no domingo com menos consultoras)
    let A=[],B=[];
    const chaveDom=JSON.stringify(c);
    if(c.sun && domingoCache.has(chaveDom)){({A,B}=domingoCache.get(chaveDom));}
    else if(c.sun){
      const consult=ids.filter(i=>i!==1), k=consult.length, half=Math.ceil(k/2);
      const avaliar=fol=>{ let cap=1e9,rk=1e9; const tot=[];
        UTEIS.forEach(d=>{ const pr=new Array(T).fill(0); ids.forEach(id=>{ if(!(fol[id]||[]).includes(d)) pr[(id===1&&T>1&&d==='QUI')?T-1:rankOf(id)]++; });
          const t=pr.reduce((a,b)=>a+b,0); tot.push(t); cap=Math.min(cap,t-T*m); rk=Math.min(rk,Math.min(...pr)-m); });
        return {cap,rk,spread:Math.max(...tot)-Math.min(...tot)}; };
      const semana=(S,comG)=>{ const ws=new Set(comG?[1,...S]:S); return avaliar(folgasEq(ids.map(id=>({id,rank:rankOf(id),nf:ws.has(id)?2:1})),UTEIS,T)); };
      const balDom=(S,comG)=>{ const cnt=new Array(T).fill(0); (comG?[1,...S]:S).forEach(id=>cnt[rankOf(id)]++); return Math.max(...cnt)-Math.min(...cnt); };
      const cmp=(a,b)=>{ for(let i=0;i<a.length;i++){ if(a[i]!==b[i]) return a[i]-b[i]; } return 0; };
      let best=null;
      const testar=S=>{ const Ss=new Set(S), R=consult.filter(x=>!Ss.has(x)), e1=semana(S,false), e2=semana(R,true);
        const sc=[Math.min(e1.cap,e2.cap),Math.min(e1.rk,e2.rk),-(e1.spread+e2.spread),-(balDom(S,false)+balDom(R,true))];
        if(!best||cmp(sc,best.sc)>0) best={sc,A:S,B:R}; };
      const ord=consult.slice().sort((a,b)=>rankOf(a)-rankOf(b)||a-b);
      testar(ord.filter((_,i)=>i%2===0));
      if(k<=12){ const pc=x=>{let q=0;while(x){x&=x-1;q++;}return q;};
        for(let mask=0;mask<(1<<k);mask++){ if(pc(mask)===half) testar(consult.filter((_,i)=>mask&(1<<i))); } }
      A=best.A; B=best.B; domingoCache.set(chaveDom,{A,B});
    }
    const weeks=[];
    {
      const dom=iso(dias[0]), winR={}, full={}, timeX={}, extraR={}, fechadoPor={}, lab={};
      dias.forEach((dt,i)=>{ const d=ORDEM[i], k=iso(dt), base=baseDia(c,d), o=diaEf(l.cod,k,mes);
        lab[d]=`${d} ${ddmm(dt)}`;
        if(!base){ if(o&&!o.fechado&&o.hr) extraR[d]=o.hr; return; }   // dia em que a loja normalmente fecha, aberto pela supervisora (dia extra)
        if(o&&o.fechado){ fechadoPor[d]=((ESPECIAIS[k]&&ESPECIAIS[k].fer)||o.mun)?'fer':'fech'; return; }
        // a escala é montada no horário normal (encurtado se a loja abrir mais tarde/fechar mais cedo);
        // o que a loja AMPLIAR além do normal o time cobre como aumento de carga (roxo), sem mexer nos outros dias
        const F=(o&&o.hr)?o.hr:base, Wd=[Math.max(F[0],base[0]),Math.min(F[1],base[1])];
        winR[d]=Wd[1]>Wd[0]?Wd:F; full[d]=F; if(o&&o.time) timeX[d]=o.time; });
      const ws=c.sun?new Set(grupoA(dias[0])?A:[1,...B]):new Set();   // domingos intercalados ao longo do ano: metade A / metade B + gerente
      const cand=UTEIS.filter(d=>winR[d]);
      const nfOf=id=>c.sun?(ws.has(id)?2:1):(c.sat?1:0);      // mesmas folgas de sempre; dia fechado vira folga extra
      const fol=folgasEq(ids.map(id=>({id,rank:rankOf(id),nf:Math.min(nfOf(id),cand.length)})),cand,T);
      // semana com loja fechada: a meta perde só o peso do dia fechado (proporção do tempo de loja que a pessoa deixa de ter)
      let alvoDe=()=>SEM_CHEIA;
      if(Object.keys(fechadoPor).length){
        const winB={}; ORDEM.forEach(d=>{ const b=baseDia(c,d); if(b) winB[d]=b; });
        const candN=UTEIS.filter(d=>winB[d]), cap=d=>Math.min(winB[d][1]-winB[d][0],MAXDIA);
        const folN=folgasEq(ids.map(id=>({id,rank:rankOf(id),nf:Math.min(nfOf(id),candN.length)})),candN,T);   // como seria a semana sem o feriado
        alvoDe=(id,work)=>{ let capN=0, capA=0;
          ORDEM.forEach(d=>{ if(!winB[d])return; if(d==='DOM'){ if(ws.has(id))capN+=cap(d); return; } if(!(folN[id]||[]).includes(d))capN+=cap(d); });
          work.forEach(d=>capA+=cap(d));
          return capN?Math.min(SEM_CHEIA,Math.round(SEM_CHEIA*capA/capN/5)*5):SEM_CHEIA; };
      }
      const colabs=ids.map(id=>{ const work=new Set();
        ORDEM.forEach(d=>{ if(!winR[d])return; if(d==='DOM'){ if(ws.has(id))work.add(d); return; } if(!(fol[id]||[]).includes(d))work.add(d); });
        return {id,ger:id===1,rank:rankOf(id),work,autoDias:work.size,alvo:alvoDe(id,work)}; });
      const pre=`${mes}|${l.cod}|${dom}|`;
      colabs.forEach(co=>ORDEM.forEach(d=>{ const v=edicaoCelula('ovr',`${pre}${co.id}|${d}`); if(!v)return;
        if(v==='trab'){ if(winR[d])co.work.add(d); } else co.work.delete(d); }));
      const apo={}; dias.forEach((dt,i)=>{ const As=apSlots(l.cod,mes).flatMap((a,ai)=>{const A=(a.dias||{})[iso(dt)];return Array.isArray(A)?jornadaApoio(l.cod,ai,iso(dt),A,mes).segmentos.map(H=>Object.assign(H,{apoId:ai})):[];}); if(As.length) apo[ORDEM[i]]=As; });   // apoio não conta durante o intervalo
      const issues=processa(colabs,winR,m,T,lab,apo);
      // aumentos sobre o turno automático — só alargam, nunca encurtam, dentro do horário da loja e com teto de 12h no dia:
      // 1) loja abre mais cedo/fecha mais tarde → quem abre/fecha acompanha; 2) "+X para o time" → T1 sai mais tarde, T2 entra mais cedo;
      // 3) aumento individual feito na célula
      colabs.forEach(co=>{ co.extra=0; co.menos=0; co.ext={}; co.cut={}; co.orig={}; co.pre={};
        ORDEM.forEach(d=>{ const p=co.place[d]; if(!p||!winR[d]||!co.work.has(d))return;
          const F=full[d], W=winR[d], abre=p.start===W[0], fecha=p.end===W[1]; let st=p.start, en=p.end;
          const teto=()=>{ if(en-st>MAX_DIA_EXT){ if(fecha&&!abre) st=en-MAX_DIA_EXT; else en=st+MAX_DIA_EXT; } };   // corta do lado que não abre/fecha a loja
          if(abre) st=F[0];   // prioridade: a abertura e o fechamento da loja sempre cobertos
          if(fecha) en=F[1];
          teto();
          if(timeX[d]){ let x=Math.min(timeX[d],MAX_DIA_EXT-(en-st));   // aumento do time só no espaço que sobra até 12h
            const e2=Math.min(F[1],en+x); x-=e2-en; en=e2; st=Math.max(F[0],st-x); }   // estica o fim; o que não couber, o começo
          co.pre[d]={start:st,end:en};
          const e=edicaoCelula('ext',`${pre}${co.id}|${d}`); if(e){ st=Math.max(F[0],e[0]); en=Math.min(F[1],Math.max(st+15,e[1])); teto(); }   // horário editado pela gerente (aumenta ou encurta)
          const add=(en-st)-(p.end-p.start); if(!add&&st===p.start)return;
          co.orig[d]={start:p.start,end:p.end}; co.place[d]={start:st,end:en}; co.total+=add;
          if(add>0){ co.ext[d]=true; co.extra+=add; } else if(add<0){ co.cut[d]=true; co.menos-=add; } }); });
      // dia extra: só trabalha quem a supervisora escalar; faz o horário da loja (até 12h) como aumento, sem mexer nos outros dias
      ORDEM.forEach(d=>{ const X=extraR[d]; if(!X)return;
        const quem=colabs.filter(co=>edicaoCelula('ovr',`${pre}${co.id}|${d}`)==='trab');
        if(quem.length+contarApoios(apo[d])<m) issues.push(`${lab[d]}: loja aberta (dia extra) com ${quem.length} pessoa(s)${apo[d]?` + ${contarApoios(apo[d])} apoio`:''} — marque quem trabalha (mínimo ${m}).`);
        quem.forEach(co=>{ const L=Math.min(X[1]-X[0],MAX_DIA_EXT), r=Math.min(co.rank||0,T-1), st=(T>1&&r>=T-1)?X[1]-L:X[0];
          (co.xd||(co.xd=new Set())).add(d); co.place[d]={start:st,end:st+L}; co.tier[d]=r; co.ext[d]=true; co.extra+=L; co.total+=L; }); });
      const wk={mes,cod:l.cod,cfg:c,alm:almSemana(mes,l.cod,dom),w,dom,pre,dias,winR,full,timeX,extraR,apo,fechadoPor,lab,ws,T,colabs,issues};
      removerAusentes(mes,l.cod,wk); if(metaMes(mes,l.cod).semanas?.[dom]?.replica){wk.ws=new Set(colabs.filter(co=>co.work.has('DOM')||co.xd?.has('DOM')).map(co=>co.id));}
      weeks.push(wk);
    }
    const expl=[];
    if(c.sun && T>1){ const wsN=q=>Math.ceil(q/2), minDia=q=>Math.floor((3*q-wsN(q))/4);
      if(minDia(c.n)<T*m){ let need=c.n; while(need<30 && minDia(need)<T*(need>4?2:1)) need++;
        expl.push(`Por que não fecha: com os domingos intercalados, quem trabalha no domingo folga 2 dias na semana — com ${c.n} colaboradores sobram só ${minDia(c.n)} pessoa(s) em alguns dias úteis, mas ${T} turnos com mínimo ${m} em cada pedem ${T*m}. Com ${need} colaboradores a escala fecha.`); } }
    return {err:[],expl,weeks,c,mesIdx:mm-1};
  }

  function montarMes(mes,l){
    const domingoCache=new Map();
    const semanas=semanasDoMes(mes).map((ds,i)=>({...montarSemana(mes,l,ds,i,domingoCache),dom:iso(ds[0]),dias:ds,w:i}));
    return {semanas,err:[],expl:[...new Set(semanas.flatMap(r=>r.expl||[]))],weeks:semanas.flatMap(r=>r.weeks),c:cfgMes(mes,l),mesIdx:+mes.split('-')[1]-1};
  }
  function cabecalho(l,c,dt,i,mesIdx,horario){
    const d=ORDEM[i], k=iso(dt), fora=dt.getMonth()!==mesIdx, esp=ESPECIAIS[k], o=diaEf(l.cod,k), base=baseDia(c,d);
    const cls=d==='SAB'?'th-sab':d==='DOM'?'th-dom':d==='SEX'?'th-sex':'th-seg';
    const fer=(esp&&esp.fer)||(o&&o.mun), tags=[];
    if(esp) tags.push(`<span class="dz-tag ${esp.fer?'fer':'esp'}">${esp.nome}</span>`);
    if(o&&o.mun) tags.push(`<span class="dz-tag fer">Feriado municipal</span>`);
    if(base&&o&&o.fechado) tags.push(`<span class="dz-tag fech">Loja fechada</span>`);
    else if(base&&o&&o.hr&&(o.hr[0]!==base[0]||o.hr[1]!==base[1])) tags.push(`<span class="dz-tag hr">${hhmm(o.hr[0])}–${hhmm(o.hr[1])}</span>`);
    else if(!base&&o&&!o.fechado&&o.hr) tags.push(`<span class="dz-tag ext">aberta ${hhmm(o.hr[0])}–${hhmm(o.hr[1])}</span>`);
    if(base&&o&&o.time&&!o.fechado) tags.push(`<span class="dz-tag ext">time +${dur(o.time)}</span>`);
    if(esp&&base&&!(o&&o.def)) tags.push(`<span class="dz-tag def">⚠ definir horário</span>`);
    if(fora) tags.unshift(`<span class="dz-tag mes">${NOMES_MES[dt.getMonth()].slice(0,3).toLowerCase()}</span>`);   // dia de outro mês: faz parte da semana e edita normalmente
    const data = `${d} ${ddmm(dt)}`;
    const ly = vendasLy(l.cod, k);
    return `<th class="${cls}${fer?' dz-fer':''} dz-click" data-mhead="${k}">
      <div>
        <button type="button" class="day-heat-btn" data-open-day-heat aria-haspopup="dialog" aria-label="Abrir mapa de calor de ${data}">${data}</button>
        <button type="button" class="day-heat-btn" data-edit-day aria-label="Editar horário · ${data}" title="Editar horário, carga ou feriado">✎</button>
      </div>
      ${ly.future?'':`<span class="day-ly" data-day-ly="${k}" title="Líquido − troca em ${heatDateFormat.format(ly.date)}"${ly.value==null?' data-missing':''}>${rotuloLy(ly.value)}</span>`}
      <button type="button" class="day-heat-btn day-heat-launch" data-day-heat="${k}" ${horario?`data-heat-open="${horario[0]}" data-heat-close="${horario[1]}"`:''}
        aria-haspopup="dialog" aria-label="Mapa de calor · ${data}">Mapa de calor</button>
      ${tags.join('')}</th>`;
  }
  // intervalo (CLT): até 4h trabalhadas, sem; de 4h a 6h, 15 min; acima de 6h, 1h. Não conta como hora trabalhada.
  // Mostra a jornada na loja: T1 sai mais tarde; intermediário e T2 chegam mais cedo.
  const intervalo=(L,alm=60)=>L>360?alm:L>240?15:0;   // acima de 6h: almoço da loja (CLT: 1h a 2h)
  function jornada(co,d,wk){ const p=co.place[d], iv=intervalo(p.end-p.start,wk?wk.alm:60); return (co.tier[d]||0)===0?{ini:p.start,fim:p.end+iv,iv}:{ini:p.start-iv,fim:p.end,iv}; }
  const txtIv=iv=>iv>=60?`${Math.floor(iv/60)}h${iv%60?String(iv%60).padStart(2,'0'):''}`:iv?iv+'min':'';
  function celula(wk,co,d,dt,mesIdx){
    const fora='';   // dias de outro mês fazem parte da semana: mesma aparência e edição dos demais
    if(co.aus&&co.aus[d])return `<td><span class="cell-aus ${co.aus[d].tipo}" title="${esc(nomeAusencia(co.aus[d]))}: ${co.aus[d].inicio} a ${co.aus[d].fim}">${nomeAusencia(co.aus[d])}</span></td>`;
    const jan=wk.winR[d]||wk.extraR[d], xtra=!!wk.extraR[d];
    if(!jan) return `<td class="${fora.trim()}">${wk.fechadoPor[d]==='fer'?'<span class="cell-fer">Feriado</span>':'<span class="cell-fech">Fechado</span>'}</td>`;
    const key=`${wk.pre}${co.id}|${d}`, mk=edicaoCelula('ovr',key)?'<span class="ovr-mk">✎</span>':'';
    const rot=`${co.ger?'Gerente':'C'+co.id} · ${wk.lab[d]}${xtra?' (dia extra)':''}`, wn=wk.full[d]||jan;
    const attr=`class="cell-edit${fora}" data-mcell="${key}" data-rot="${rot}" data-wi="${wn[0]}" data-wf="${wn[1]}"${xtra?' data-extra="1"':''}`;
    if(!co.work.has(d)&&!(co.xd&&co.xd.has(d))) return `<td ${attr} data-estado="folga" title="Clique para editar o dia"><span class="cell-folga">Folga${mk}</span></td>`;
    const p=co.place[d], o=co.orig[d]||p, pr=co.pre[d]||p, t=co.tier[d]||0, sw=co.swap[d]?'<span class="swap-mk" title="Troca pontual de turno, só para garantir a cobertura">⇄</span>':'';
    const ext=co.ext[d], cut=co.cut&&co.cut[d], ex=ext?'<span class="ext-mk" title="Aumento de carga horária">↑</span>':cut?'<span class="cut-mk" title="Dia encurtado pela gerente">↓</span>':'', J=jornada(co,d,wk);
    return `<td ${attr} data-estado="trab" data-ini="${p.start}" data-fim="${p.end}" data-ji="${J.ini}" data-jf="${J.fim}" data-tier="${t}" data-alm="${wk.alm}" data-oi="${pr.start}" data-of="${pr.end}" title="Na loja ${hhmm(J.ini)}-${hhmm(J.fim)} · trabalha ${dur(p.end-p.start)}${J.iv?` + ${txtIv(J.iv)} de intervalo`:' (sem intervalo)'}${ext||cut?` · horário mudado à mão (antes trabalhava ${dur(o.end-o.start)})`:''} · clique para editar o dia"><span class="${ext?'cell-ext':CLS[t]}${cut?' cell-cut':''}"><span class="cell-lbl">T${t+1}${sw}${ex}${mk}</span><span class="cell-hr">${hhmm(J.ini)}-${hhmm(J.fim)}</span>${J.iv?`<span class="cell-iv">intervalo ${txtIv(J.iv)}</span>`:''}</span></td>`;
  }
  function tabela(l,c,wk,mesIdx){
    const {w,dias}=wk;
    let lab=`📅 SEM. ${w+1} — ${ddmm(dias[0])} a ${ddmm(dias[6])}`;
    if(c.sun){ const nc=[...wk.ws].filter(x=>x!==1).length; lab+=wk.ws.has(1)?` · Domingo: gerente + ${nc} consultora(s)`:` · Domingo: ${nc} consultora(s)`; }
    const fech=ORDEM.filter(d=>wk.fechadoPor[d]).map(d=>wk.lab[d]);
    if(fech.length) lab+=` · Loja fechada: ${fech.join(', ')} → meta da semana ${dur(Math.max(...wk.colabs.map(co=>co.alvo)))}`;
    let h=`<div style="padding:5px 14px;background:rgba(26,74,138,.06);font-size:10px;font-weight:800;color:var(--azul)">${lab}</div>`;
    h+=`<div class="esc-table"><table><thead><tr><th class="th-col">Colab.</th>`;
    dias.forEach((dt,i)=>{
      const d = ORDEM[i];
      h+=cabecalho(l,c,dt,i,mesIdx,wk.full[d] || wk.extraR[d] || wk.winR[d]);
    });
    h+=`<th style="background:#1A4A8A;color:#fff;text-align:center;white-space:nowrap">⏱ Carga</th></tr></thead><tbody>`;
    wk.colabs.forEach(co=>{
      const nm=(ST.nomes[l.cod]||{})[co.id], ausMes=metaMes(wk.mes,l.cod).ausencias[co.id]||[];
      h+=`<tr style="${co.id%2?'':'background:#FAFBFD'}"><td class="td-col td-nome" data-nome="${co.id}" title="Clique para editar nome, férias ou banco de horas deste mês">${co.ger?'<span class="cell-G">G</span>':'C'+co.id}${nm?`<small class="nm">${esc(nm)}</small>`:'<small class="nm vazio">+ nome</small>'}${ausMes.length?'<small class="aus-badge">ausência no mês</small>':''}</td>`;
      dias.forEach((dt,i)=>h+=celula(wk,co,ORDEM[i],dt,mesIdx));
      const base=co.total-co.extra, cor=co.extra?'#6D28D9':Math.abs(base-co.alvo)<=1?'#1E7E34':base<co.alvo?'#D4750A':'#C0392B';
      const sub=(co.extra||co.menos)?[co.extra?`+${dur(co.extra)} de aumento`:'',co.menos?`−${dur(co.menos)} encurtado`:''].filter(Boolean).join(' · '):co.alvo<SEM_CHEIA?`meta ${dur(co.alvo)}`:'';
      h+=`<td title="Meta da semana: ${dur(co.alvo)}${co.extra?` · aumento feito à mão: +${dur(co.extra)}`:''}" style="text-align:center;font-weight:800;background:${co.extra?'#F3EEFC':'#F0F4FF'};color:${cor};white-space:nowrap">${dur(co.total)}${sub?`<div style="font-size:8px;font-weight:700;color:${co.extra?'#6D28D9':co.menos?'#D4750A':'var(--muted)'}">${sub}</div>`:''}</td></tr>`;
    });
    // últimas linhas: até 3 Apoios (estoquista/ajudante) — preenchidos dia a dia; cada um conta +1 na loja pelo horário dele
    const aps=apSlots(l.cod,wk.mes);
    aps.forEach((ap,ai)=>{ let apTot=0;
      h+=`<tr class="ap-row${ai===0?' ap-first':''}"><td class="td-col td-nome" data-nome="ap${ai}" title="Clique para escrever o nome do apoio"><span class="ap-badge">Apoio ${ai+1}</span>${ap.nome?`<small class="nm">${esc(ap.nome)}</small>`:'<small class="nm vazio">estoquista/ajudante</small>'}</td>`;
      dias.forEach((dt,i)=>{ const d=ORDEM[i], k=iso(dt), jan=wk.winR[d]||wk.extraR[d];
        if(!jan){ h+=`<td><span class="cell-fech">Fechado</span></td>`; return; }
        const F=wk.full[d]||jan, A=(ap.dias||{})[k], attr=`class="cell-edit" data-apdia="${k}" data-ap="${ai}" data-wi="${F[0]}" data-wf="${F[1]}" data-rot="Apoio ${ai+1} · ${wk.lab[d]}"`;
        if(A==='folga') h+=`<td ${attr} title="Folga do apoio — clique para mudar"><span class="cell-folga">Folga</span></td>`;
        else if(Array.isArray(A)){ const J=jornadaApoio(l.cod,ai,k,A,wk.mes); apTot+=J.liquido; h+=`<td ${attr} title="Na loja ${hhmm(A[0])}-${hhmm(A[1])} · trabalho ${dur(J.liquido)}${J.iv?' · intervalo '+txtIv(J.iv)+' às '+hhmm(J.pausaIni):''}"><span class="cell-ap"><span class="cell-lbl">APOIO</span><span class="cell-hr">${hhmm(A[0])}-${hhmm(A[1])}</span>${J.iv?`<span class="cell-iv">intervalo ${txtIv(J.iv)} · ${hhmm(J.pausaIni)}–${hhmm(J.pausaFim)}</span>`:''}</span></td>`; }
        else h+=`<td ${attr} title="Clique para escalar o apoio neste dia"><span class="cell-ap-vazio">+</span></td>`; });
      h+=`<td style="text-align:center;font-weight:800;background:#ECFDF5;color:#047857;white-space:nowrap">${apTot?dur(apTot):'—'}</td></tr>`; });
    h+=`<tr class="dz-foot"><td class="td-col">👥 Equipe</td>`;   // quantas pessoas por dia (abertura/fechamento)
    dias.forEach((dt,i)=>{ const d=ORDEM[i]; if(!wk.winR[d]&&!wk.extraR[d]){h+=`<td>—</td>`;return;}
      const tr=wk.colabs.filter(co=>co.work.has(d)||(co.xd&&co.xd.has(d))), t1=tr.filter(co=>(co.tier[d]||0)===0).length, nAp=aps.filter(ap=>Array.isArray((ap.dias||{})[iso(dt)])).length;
      h+=`<td>${tr.length}${wk.T>1&&tr.length?` <span style="font-weight:600;color:var(--muted)">(${t1}/${tr.length-t1})</span>`:''}${nAp?` <span style="color:#047857">+${nAp} apoio</span>`:''}</td>`; });
    return h+`<td></td></tr></tbody></table></div>`;
  }
  function controles(mes,l,c,week){
    const dom=week.dom;
    const tm=(r,i)=>r?hhmm(r[i]):(i?'13:00':'09:00'), mm=+mes.split('-')[1];
    const ed=edicoesSemana(mes,l.cod,dom), temEd=Object.keys(ed.ovr).length||Object.keys(ed.ext).length;
    let h=`<div class="esc-cfg" data-wcfg="${dom}">
      <label>👥 Colaboradores <input type="number" min="1" max="30" value="${c.n}" data-mk="n"></label>
      <label>🗓 Seg–Sex <input type="time" value="${tm(c.wd,0)}" data-mk="wd0"> – <input type="time" value="${tm(c.wd,1)}" data-mk="wd1"></label>
      <label><input type="checkbox" data-mk="satOn" ${c.sat?'checked':''}> Sábado <input type="time" value="${tm(c.sat,0)}" data-mk="sat0" ${c.sat?'':'disabled'}> – <input type="time" value="${tm(c.sat,1)}" data-mk="sat1" ${c.sat?'':'disabled'}></label>
      <label><input type="checkbox" data-mk="sunOn" ${c.sun?'checked':''}> Domingo <input type="time" value="${tm(c.sun,0)}" data-mk="sun0" ${c.sun?'':'disabled'}> – <input type="time" value="${tm(c.sun,1)}" data-mk="sun1" ${c.sun?'':'disabled'}></label>
      <span style="font-size:10px;font-weight:700;color:var(--muted)">vale só para esta semana</span>
      <label class="alm-cfg" title="Almoço de quem trabalha mais de 6h no dia (CLT: de 1h a 2h). Não conta nas 42h.">🍽 Almoço <input type="time" min="01:00" max="02:00" step="300" value="${hhmm(almSemana(mes,l.cod,dom))}" data-alm="1"></label>
      <span class="alm-nota" style="font-size:10px;font-weight:700;color:var(--muted)">vale só para esta semana</span>
      <label class="alm-cfg">🍽 Almoço do apoio <input type="time" min="01:00" max="02:00" step="300" value="${hhmm(almApoioDe(l.cod,mes,dom))}" data-almap="1"></label>
      <button type="button" class="esc-replicar" data-replicar-semana="1" ${week.err.length?'disabled':''}>Replicar escala</button>
      <button type="button" class="esc-limpar" data-copiar-semana="1" title="Copia apenas quadro, horários e duração do almoço; preserva os dias e as células desta semana">Copiar cabeçalho da semana anterior</button>
      ${temEd?`<button type="button" class="esc-limpar" data-mlimpar="1" title="Remover as edições manuais desta semana nesta loja">↺ Limpar edições</button>`:''}
    </div>`;
    const reg=diasMes(l.cod,mes), vis=new Set(); week.dias.forEach(dt=>vis.add(iso(dt)));
    const lista=[...vis].filter(k=>ESPECIAIS[k]||(reg[k]&&reg[k].mun)).sort();
    if(!lista.length) return h;
    const itens=lista.map(k=>{ const dt=new Date(k+'T12:00:00'), d=ORDEM[dt.getDay()], base=baseDia(c,d), o=diaEf(l.cod,k)||{};
      const nome=ESPECIAIS[k]?ESPECIAIS[k].nome:'Feriado municipal';
      if(!base) return `<span class="dz-item"><b>${d} ${ddmm(dt)}</b> ${nome} — a loja já fecha neste dia</span>`;
      const hr=o.hr||base, f=!!o.fechado;
      return `<span class="dz-item" data-dzitem="${k}"><b>${d} ${ddmm(dt)}</b> ${nome}
        <label><input type="checkbox" data-dz="fech" ${f?'checked':''}> Fechado</label>
        <input type="time" data-dz="o" value="${hhmm(hr[0])}" ${f?'disabled':''}> – <input type="time" data-dz="c" value="${hhmm(hr[1])}" ${f?'disabled':''}>
        <button type="button" class="dz-all" data-mall="${k}" title="Aplicar esta configuração às lojas autorizadas">↳ lojas autorizadas</button>
        ${reg[k]&&reg[k].mun?`<button type="button" class="dz-x" data-dzrm="${k}" title="Desmarcar feriado municipal">✕</button>`:''}</span>`; }).join('');
    return h+`<div class="esc-cfg"><span class="dz-lbl">📅 Datas especiais:</span>${itens}</div>`;
  }
  function blocoLoja(mes,l){
    const r=montarMes(mes,l), [a,mm]=mes.split('-').map(Number);
    const c=r.semanas[SEMANA].c;
    let h=`<div class="esc-wrap" data-mcod="${l.cod}"><div class="esc-hdr"><span style="font-weight:900">${l.nome}</span><span class="sp sp-${l.sup}">${l.sup}</span>${c.sun?'<span class="esc-tag">🌞 DOM</span>':''}${l.nova?'<span class="esc-tag">🆕 loja nova</span>':''}
      <div class="tags"><span class="esc-tag">${NOMES_MES[mm-1].toUpperCase()}/${a}</span><span class="esc-tag">${c.n} colaboradores · semana ${SEMANA+1}</span></div></div>`;
    if(l.nova&&!(ST.mcfg[mes]&&ST.mcfg[mes][l.cod])) h+=`<div class="esc-msg info"><strong>🆕 Loja nova:</strong><span>começou com quadro e horários padrão${l.copia?' (iguais ao RODO)':''} — confira no topo da loja.</span></div>`;
    h+=painelUltimaReplica(l.cod,r,mes);
    r.semanas.forEach((week,i)=>{
      h+=`<section class="semana-pane" data-semana-pane="${i}"${i===SEMANA?'':' hidden'}>`;
      const errs=week.weeks.some(wk=>wk.issues.some(it=>typeof it==='string'))?[...week.expl]:[], warns=[], pend=[];
      week.weeks.forEach(wk=>{
        wk.issues.forEach(it=>{if(typeof it==='string')errs.push(it);else warns.push(it.txt);});
        wk.dias.forEach(dt=>{const k=iso(dt),e=ESPECIAIS[k],o=diaEf(l.cod,k,mes);
          if(e&&baseDia(wk.cfg,ORDEM[dt.getDay()])&&!(o&&o.def))pend.push(`${ORDEM[dt.getDay()]} ${ddmm(dt)} (${e.nome})`);});
      });
      if(pend.length)h+=`<div class="esc-msg info"><strong>📌 Defina o horário das datas especiais:</strong><span>${pend.join(' · ')} — por enquanto estão com o horário normal da loja.</span></div>`;
      if(errs.length)h+=`<div class="esc-msg err"><strong>⚠️ Pontos que ferem as regras:</strong>${errs.map(e=>`<span>• ${e}</span>`).join('')}</div>`;
      if(warns.length)h+=`<div class="esc-msg warn"><strong>Atenção:</strong>${warns.map(e=>`<span>• ${e}</span>`).join('')}</div>`;
      h+=`<div class="esc-cfg" style="font-weight:800">Configuração da semana ${i+1} · ${ddmm(week.dias[0])}–${ddmm(week.dias[6])}</div>`;
      h+=controles(mes,l,week.c,week);
      if(week.err.length)h+=`<div class="esc-msg err"><strong>⛔ Ajuste os dados desta semana:</strong>${week.err.map(e=>`<span>• ${e}</span>`).join('')}</div>`;
      else h+=tabela(l,week.c,week.weeks[0],r.mesIdx);
      h+='</section>';
    });
    return h+'</div>';
  }
  let MES='2027-01', SEMANA=0, FIL={sup:'',lojas:[]};   // filtro aplicado: só muda ao clicar em Filtrar
  const lojasFiltradas=()=>{ if(!pronto||!FIL.sup) return [];
    const base=FIL.sup==='*'?LOJAS_ESC:LOJAS_ESC.filter(l=>l.sup===FIL.sup);
    return FIL.lojas.length?base.filter(l=>FIL.lojas.includes(l.cod)):base; };
  function renderMes(){
    fecharPop();
    const cont=document.getElementById('cMes'); if(!cont)return;
    const [a,mm]=MES.split('-').map(Number), sw=semanasDoMes(MES), nome=`${NOMES_MES[mm-1]}/${a}`;
    const tit=document.getElementById('mesTitulo'); if(tit) tit.textContent=`📅 ${nome} · ${ddmm(sw[0][0])} a ${ddmm(sw[sw.length-1][6])}`;
    SEMANA=Math.min(SEMANA,sw.length-1);
    const tabs=document.getElementById('semanasTabs');
    if(tabs){
      tabs.innerHTML=sw.map((ds,i)=>`<button type="button" data-semana-tab="${i}" aria-pressed="${i===SEMANA}">Semana ${i+1}<small>${ddmm(ds[0])} a ${ddmm(ds[6])}</small></button>`).join('');
      tabs.onclick=e=>{const b=e.target.closest('[data-semana-tab]');if(!b)return;SEMANA=+b.dataset.semanaTab;renderMes();tabs.querySelector(`[data-semana-tab="${SEMANA}"]`)?.focus({preventScroll:true});};
    }
    const lojas=lojasFiltradas(), bp=document.getElementById('btnPdf'); if(bp) bp.disabled=!lojas.length;
    let H=`<div class="alert al-b" style="margin-bottom:12px"><span class="ico">🗓️</span><div class="txt"><strong>Escala 5×2 de ${nome}</strong> — semanas de DOM a SÁB (os dias de outros meses levam uma etiqueta com o mês e são editados normalmente, pois fazem parte da semana). Cada mês é uma simulação própria: selecione <strong>Semana 1, Semana 2…</strong> para ver o quadro, os horários, os avisos e a escala da semana. As configurações valem só para a semana selecionada; o PDF continua exportando o mês inteiro.
      Regras: 42h, folga só de Seg a Qui, mínimo 2 por turno, domingos intercalados (gerente no domingo com menos consultoras), T1 no início da lista e T2 no fim, gerente no T1 de Seg a Qua e no T2 de Qui a Sáb.
      <br><strong>Feriados nacionais</strong> começam com a loja fechada; <strong>datas especiais</strong> (vésperas, Carnaval, Corpus Christi) com horário a definir. O botão <strong>"↳ lojas autorizadas"</strong> copia a configuração da data para todas. Clique em <strong>Mapa de calor</strong> abaixo da data para ver os cupons por hora e o LY.
      <br>Semana com loja fechada: o dia fechado é folga extra e a meta da semana perde só o peso daquele dia (ex.: sem uma sexta, 42h → 33h36; sem um sábado de 4h, cai menos). <br><strong>Lápis no cabeçalho:</strong> mude o horário da loja (o time acompanha a abertura e o fechamento novos), dê <strong>+X horas para todo o time</strong> ou marque feriado municipal. <strong>Quadrado do dia:</strong> folga/trabalho ou mudar o horário só daquela pessoa — aumentar ou encurtar (ex.: para caber o intervalo no horário da loja); o dia encurtado ganha ↓ e a carga mostra quanto ficou a menos. Dia em <span class="cell-ext" style="min-width:0;padding:0 6px">roxo</span> = aumento de carga, até <strong>12h no dia</strong> (8h + 2h de banco de horas + 2h de hora extra). <strong>Horário na célula</strong> = chegada e saída, já com o intervalo (até 4h sem; de 4h a 6h, 15 min; acima de 6h, o almoço da loja — 1h a 2h, padrão 1h, ajustável em 🍽 Almoço). O intervalo não conta nas 42h: T1 sai mais tarde, quem é do meio e T2 chegam mais cedo. <strong>Coluna G/C:</strong> clique para editar o nome (vale para todos os meses) ou registrar <strong>férias e folga de banco de horas</strong> por período, só neste mês. A ausência retira a pessoa da cobertura sem apagar a escala cadastrada. <strong>Linhas Apoio 1, 2 e 3</strong> (estoquista/ajudante): marque o horário dia a dia — não mudam a escala das consultoras, cada apoio escalado conta <strong>+1 na loja fora do intervalo</strong> (reforça a abertura se entra na abertura, o fechamento se sai no fechamento). Cabeçalho e almoço são independentes por semana; datas e apoios mantêm seu registro mensal. Tudo fica salvo.</div></div>`;
    if(!FIL.sup) H+=`<div class="m-vazio">Escolha a supervisora acima e clique em <strong>Filtrar</strong> para ver as escalas.</div>`;
    lojas.forEach(l=>H+=blocoLoja(MES,l));
    cont.innerHTML=H;
    carregarVendas();
  }

  const apSlots=(cod,mes=MES)=>{ const a=metaMes(mes,cod).apoio, arr=Array.isArray(a)?a:a?[a]:[], leg=ST.apoio[cod], nomes=Array.isArray(leg)?leg:leg?[leg]:[]; return [0,1,2].map(i=>({...arr[i],...(nomes[i]&&Object.hasOwn(nomes[i],'nome')?{nome:nomes[i].nome}:{} )})); };   // 3 linhas de Apoio por loja
  const contarApoios=arr=>new Set((arr||[]).map(A=>A.apoId)).size;
  const apSlotW=(cod,i,mes=MES)=>{ const r=metaMes(mes,cod); let a=r.apoio; if(!Array.isArray(a)) a=r.apoio=a?[a]:[]; while(a.length<=i)a.push({}); if(!a[i]||typeof a[i]!=='object')a[i]={}; return a[i]; };
  const apNomeW=(cod,i)=>{let a=ST.apoio[cod];if(!Array.isArray(a))a=ST.apoio[cod]=a?[a]:[];while(a.length<=i)a.push({});return a[i];};
  const almApoioDe=(cod,mes=MES,dom=null)=>{const r=dom?metaSemana(mes,cod,dom):metaMes(mes,cod);return r.almApoio==null?(dom?almSemana(mes,cod,dom):almDe(cod,mes)):r.almApoio;};
  function jornadaApoio(cod,ai,k,A,mes=MES){
    const r=metaMes(mes,cod), pausa=((r.apoioPausas||{})[ai]||{})[k], L=A[1]-A[0], alm=almApoioDe(cod,mes,domDaData(k));
    const padrao=L>375?alm:L>240?15:0, iv=pausa?+pausa.duracao:padrao;
    const pausaIni=iv?(pausa&&pausa.inicio!=null?+pausa.inicio:A[0]+Math.floor((L-iv)/2)):A[0];
    return {ini:A[0],fim:A[1],iv,pausaIni,pausaFim:pausaIni+iv,liquido:L-iv,
      segmentos:iv?[[A[0],pausaIni],[pausaIni+iv,A[1]]].filter(H=>H[1]>H[0]):[[...A]]};
  }
  const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':(v&&typeof v==='object')?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v===undefined?null:v);
  const daLoja=c=>String(c);
  function doLoja(cod){ const c=daLoja(cod), m={}, o={}, x={};   // tudo o que foi editado de UMA loja
    Object.keys(ST.mcfg).forEach(mes=>{ const v=(ST.mcfg[mes]||{})[c]; if(v) m[mes]=v; });
    Object.keys(ST.ovr).forEach(k=>{ if(k.split('|')[1]===c) o[k]=ST.ovr[k]; });
    Object.keys(ST.ext).forEach(k=>{ if(k.split('|')[1]===c) x[k]=ST.ext[k]; });
    return {dias:ST.dias[c]||{}, mcfg:m, ovr:o, ext:x, nomes:ST.nomes[c]||{}, apoio:ST.apoio[c]||[], alm:ST.alm[c]||null, mensal:Object.fromEntries(Object.entries(ST.mensal).filter(([,r])=>r[c]).map(([mes,r])=>[mes,clone(r[c])]))}; }
  function poeLoja(cod,p){ const c=daLoja(cod); p=p||{};
    if(p.dias&&Object.keys(p.dias).length) ST.dias[c]=p.dias; else delete ST.dias[c];
    Object.keys(ST.mcfg).forEach(mes=>{ if(ST.mcfg[mes]) delete ST.mcfg[mes][c]; });
    Object.entries(p.mcfg||{}).forEach(([mes,v])=>{ (ST.mcfg[mes]||(ST.mcfg[mes]={}))[c]=v; });
    Object.keys(ST.ovr).forEach(k=>{ if(k.split('|')[1]===c) delete ST.ovr[k]; }); Object.entries(p.ovr||{}).forEach(([key,value])=>{if(key.split('|')[1]===c) ST.ovr[key]=value;});
    Object.keys(ST.ext).forEach(k=>{ if(k.split('|')[1]===c) delete ST.ext[k]; }); Object.entries(p.ext||{}).forEach(([key,value])=>{if(key.split('|')[1]===c) ST.ext[key]=value;});
    if(p.nomes&&Object.keys(p.nomes).length) ST.nomes[c]=p.nomes; else delete ST.nomes[c];
    if(p.apoio&&Object.keys(p.apoio).length) ST.apoio[c]=p.apoio; else delete ST.apoio[c];
    if(p.alm) ST.alm[c]=p.alm; else delete ST.alm[c];
    if(Object.hasOwn(p,'mensal')){
      Object.keys(ST.mensal).forEach(mes=>{delete ST.mensal[mes][c];});
      Object.entries(p.mensal||{}).forEach(([mes,r])=>{(ST.mensal[mes]||(ST.mensal[mes]={}))[c]=clone(r);});
    }
    prepararLoja(c); }
  // Registros adicionais isolados: clientes da versão anterior ignoram esses códigos
  // e continuam sem poder sobrescrever férias, pausas e fotografias mensais novas.
  const codRecursos=c=>-(1000000+(+c));
  const baseLoja=c=>{const d=clone(doLoja(c));delete d.mensal;return d;};
  const temSemanas=d=>Object.values(d.mensal||{}).some(m=>m.semanas&&Object.keys(m.semanas).length);
  const recursosLoja=c=>{const d={tipo:'config_mensal_v2',cod_loja:+c,mensal:clone(doLoja(c).mensal)};if(temSemanas(d))d.formato_semanal=1;return d;};
  const SB=perfil.client;
  let pronto=false, ultimo={}, remoto={}, ultimoExtra={}, remotoExtra={}, versaoExtra={}, emEnvio={}, conflitosExtra=new Set(), tmr=null, salvando=false, pend=false;
  function status(t,cls){ const e=document.getElementById('mSync'); if(e){ e.textContent=t; e.className='m-sync '+(cls||''); e.hidden=false; } }
  async function sincronizar(){
    if(!SB||!pronto) return; if(salvando){ pend=true; return; } salvando=true; pend=false;
    const linhas=[]; Object.keys(porCod).forEach(c=>{
      const d=baseLoja(c), k=canon(d), extra=recursosLoja(c), ke=canon(extra);
      if(k!==ultimo[c])linhas.push({cod:+c,loja:c,dados:d,k,extra:false});
      if(ke!==ultimoExtra[c])linhas.push({cod:codRecursos(c),loja:c,dados:extra,k:ke,extra:true});
    });
    if(linhas.length){ status('Salvando…','on');
      try{
        const comuns=linhas.filter(r=>!r.extra||!r.dados.formato_semanal);
        const semanais=linhas.filter(r=>r.extra&&r.dados.formato_semanal);
        if(comuns.length){const stamp=new Date().toISOString();const {error}=await SB.from('escala_lojas').upsert(comuns.map(r=>({cod:r.cod,dados:r.dados,atualizado_em:stamp})));if(error)throw error;
          comuns.forEach(r=>{if(r.extra){ultimoExtra[r.loja]=r.k;remotoExtra[r.loja]=r.k;versaoExtra[r.loja]=stamp;}else{ultimo[r.loja]=r.k;remoto[r.loja]=r.k;}});}
        for(const r of semanais){
          if(conflitosExtra.has(r.loja))continue;
          emEnvio[r.loja]=r.k;
          try{
            const {data,error}=await SB.rpc('escala_salvar_recursos_semanais',{registro:r.cod,conteudo:r.dados,versao:versaoExtra[r.loja]||null});
            if(error){if(error.code==='40001'||error.code==='23505'){conflitosExtra.add(r.loja);continue;}throw error;}
            if(!data)throw new Error('Versão de gravação ausente');
            versaoExtra[r.loja]=data;ultimoExtra[r.loja]=r.k;remotoExtra[r.loja]=r.k;
          }finally{delete emEnvio[r.loja];}
        }
        if(conflitosExtra.size)status('⚠️ Outra sessão alterou anotações da loja. Não salvamos a versão antiga. Confira e atualize a página antes de editar de novo.','err');
        else status('✓ Salvo no link','ok');
      }catch(e){ status(conflitosExtra.size?'⚠️ Conflito de versão; confira e atualize antes de editar.':'⚠️ Não salvou — confira a internet (tenta de novo na próxima alteração)','err'); } }
    salvando=false; if(pend) sincronizar(); }
  const salvar=()=>{ if(tmr)clearTimeout(tmr); tmr=setTimeout(sincronizar,500); };
  const visivel=()=>{ const p=document.getElementById('panel-mes'); return !!(p&&p.classList.contains('on')); };
  const atualizar=()=>{ if(visivel()) renderMes(); if(window.renderSup) window.renderSup(); };
  function recebe(r){
    const d=r.dados||{}, k=canon(d);
    if(r.cod<0){
      const c=String(d.cod_loja); if(d.tipo!=='config_mensal_v2'||!porCod[c]||r.cod!==codRecursos(c))return false;
      if(k===remotoExtra[c]||k===emEnvio[c]){versaoExtra[c]=r.atualizado_em||versaoExtra[c];return false;}
      if(pronto&&ultimoExtra[c]&&canon(recursosLoja(c))!==ultimoExtra[c]&&(temSemanas(recursosLoja(c))||temSemanas(d))){
        conflitosExtra.add(c);status('⚠️ Outra sessão alterou a loja. Não sobrescrevemos os dados. Confira e atualize a página.','err');return false;
      }
      versaoExtra[c]=r.atualizado_em||null;
      Object.keys(ST.mensal).forEach(mes=>{delete ST.mensal[mes][c];});
      Object.entries(d.mensal||{}).forEach(([mes,v])=>{(ST.mensal[mes]||(ST.mensal[mes]={}))[c]=clone(v);});
      prepararLoja(c);remotoExtra[c]=k;ultimoExtra[c]=canon(recursosLoja(c));return true;
    }
    const c=daLoja(r.cod); if(!porCod[c]||k===remoto[c])return false;
    poeLoja(c,clone(d)); remoto[c]=k; ultimo[c]=canon(baseLoja(c)); return true;
  }
  async function puxar(primeira){
    const {data,error}=await SB.from('escala_lojas').select('cod,dados,atualizado_em'); if(error) throw error;
    let mudou=false; const veio=new Set();
    if(primeira){ST.mensal={};remoto={};remotoExtra={};versaoExtra={};conflitosExtra.clear();}
    (data||[]).filter(r=>r.cod>0).forEach(r=>{ veio.add(daLoja(r.cod)); if(recebe(r)) mudou=true; });
    if(primeira) Object.keys(porCod).forEach(c=>{ if(!veio.has(c)){ poeLoja(c,{}); ultimo[c]=canon(baseLoja(c)); mudou=true; } });
    (data||[]).filter(r=>r.cod<0).forEach(r=>{if(recebe(r))mudou=true;});
    if(primeira)Object.keys(porCod).forEach(c=>{ultimoExtra[c]=canon(recursosLoja(c));});
    if(mudou) atualizar(); }
  (async()=>{
    status('Carregando escala…','on');
    try{
      await puxar(true); pronto=true; status('✓ Salvo no link','ok');
      atualizar();
      SB.channel('escala_lojas').on('postgres_changes',{event:'*',schema:'public',table:'escala_lojas'},pl=>{
        if(pl.new&&pl.new.cod&&recebe(pl.new)) atualizar();
      }).subscribe();
      document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&pronto) puxar(false).then(()=>sincronizar()).catch(()=>{}); });
    }catch(e){
      status('Não foi possível carregar a escala. Atualize a página para tentar novamente.','err');
    }
  })();

  document.addEventListener('change',e=>{
    const t=e.target; if(!t.dataset||!t.closest)return;
    const wrap=t.closest('[data-mcod]'); if(!wrap)return;
    if(!pronto)return;
    const cod=+wrap.dataset.mcod; if(!porCod[cod])return;
    const scope=t.closest('[data-wcfg]'), dom=scope?.dataset.wcfg;
    if(t.dataset.alm||t.dataset.almap){ if(!dom)return; const v=toMin(t.value||'x'), nota=scope.querySelector('.alm-nota');
      if(isNaN(v)||v<60||v>120){ t.value=hhmm(t.dataset.almap?almApoioDe(cod,MES,dom):almSemana(MES,cod,dom)); if(nota){ nota.textContent='A CLT pede de 1h a 2h de almoço'; nota.style.color='#C0392B'; } return; }
      editarSemana(MES,cod,dom)[t.dataset.almap?'almApoio':'alm']=v;
      salvar(); renderMes(); return; }
    if(t.dataset.mk){ if(!dom)return; const g=q=>scope.querySelector(`[data-mk="${q}"]`);
      const c={n:Math.max(1,Math.min(30,parseInt(g('n').value||'1',10)||1)), wd:[toMin(g('wd0').value),toMin(g('wd1').value)],
        sat:g('satOn').checked?[toMin(g('sat0').value),toMin(g('sat1').value)]:null,
        sun:g('sunOn').checked?[toMin(g('sun0').value),toMin(g('sun1').value)]:null};
      if([c.wd,c.sat,c.sun].filter(Boolean).some(r=>!r.every(Number.isFinite)||r[1]<=r[0])){ const n=scope.querySelector('.alm-nota'); if(n){n.textContent='Horário inválido: fechamento deve ser depois da abertura.';n.style.color='#C0392B';} return; }
      editarSemana(MES,cod,dom).cfg=c;
      salvar(); renderMes(); if(MES==='2027-01'&&window.renderSup) window.renderSup(); return; }
    if(t.dataset.dz){ const item=t.closest('[data-dzitem]'); if(!item)return;
      const k=item.dataset.dzitem, g=q=>item.querySelector(`[data-dz="${q}"]`), reg=diasMes(cod);
      reg[k]={...(reg[k]||{}), fechado:g('fech').checked, hr:[toMin(g('o').value),toMin(g('c').value)], def:true};
      salvar(); renderMes(); }
  });
  document.addEventListener('click',e=>{
    const tg=e.target; if(!tg.closest)return;
    const pp=document.querySelector('.m-pop'); if(pp&&!pp.hidden&&!pp.contains(tg)) fecharPop();   // clique fora fecha o mini-menu
    const wrap=tg.closest('[data-mcod]'); if(!wrap)return;
    if(!pronto)return;
    const cod=+wrap.dataset.mcod;
    if(tg.closest('[data-desfazer-replica]')){desfazerReplica(cod,false);return;}
    if(tg.closest('[data-confirmar-desfazer]')){desfazerReplica(cod,true);return;}
    if(tg.closest('[data-cancelar-desfazer]')){const u=ultimaReplica.get(String(cod));if(u){delete u.confirmar;renderMes();}return;}
    const replica=tg.closest('[data-replicar-semana]');
    if(replica){ const dom=replica.closest('[data-wcfg]')?.dataset.wcfg;if(dom)abrirReplica(cod,dom);return; }
    const weeklyCopy=tg.closest('[data-copiar-semana]');
    if(weeklyCopy){ const dom=weeklyCopy.closest('[data-wcfg]')?.dataset.wcfg;
      if(dom){copiarSemanaAnterior(MES,cod,dom);salvar();renderMes();} return; }
    const head=tg.closest('[data-mhead]');
    if(head){
      const heat = tg.closest('[data-day-heat], [data-open-day-heat]');
      if(heat) abrirMapaDeCalor(porCod[cod], head.querySelector('[data-day-heat]').dataset);
      else abrirPopDia(head,cod);
      return;
    }
    const nmc=tg.closest('[data-nome]'); if(nmc){ abrirPopNome(nmc,cod); return; }
    const apc=tg.closest('[data-apdia]'); if(apc){ abrirPopApoio(apc,cod); return; }
    const rm=tg.closest('[data-dzrm]');
    if(rm){ delete diasMes(cod)[rm.dataset.dzrm]; salvar(); renderMes(); return; }
    const all=tg.closest('[data-mall]');
    if(all){ const k=all.dataset.mall, src=diaEf(cod,k)||{}, dt=new Date(k+'T12:00:00');
      const desc=src.fechado?'loja fechada':src.hr?`horário ${hhmm(src.hr[0])}–${hhmm(src.hr[1])}, dentro do horário de cada loja`:'horário normal de cada loja';
      if(!all.dataset.armed){   // confirmação dentro da página (o painel publicado bloqueia janelas de confirmação)
        all.dataset.armed='1'; all.classList.add('armed'); all.textContent='Confirmar nas lojas autorizadas?'; all.title=`Aplicar ${ddmm(dt)} (${desc}) às lojas autorizadas`;
        setTimeout(()=>{ if(all.isConnected&&all.dataset.armed){ delete all.dataset.armed; all.classList.remove('armed'); all.textContent='↳ lojas autorizadas'; } },5000);
        return; }
      const dSem=ORDEM[dt.getDay()], sb=baseDia(cfgSemana(MES,porCod[cod],domDaData(k)),dSem)||[0,1440];
      const mudaAbre=src.hr&&src.hr[0]!==sb[0], mudaFecha=src.hr&&src.hr[1]!==sb[1];   // aplica só o que foi alterado na loja de origem
      LOJAS_ESC.forEach(l2=>{ const b=baseDia(cfgSemana(MES,l2,domDaData(k)),dSem); if(!b)return;   // loja que já fecha neste dia: nada a aplicar
        const reg=diasMes(l2.cod), prev=reg[k]||{};
        let hr=src.hr?[mudaAbre?Math.max(src.hr[0],b[0]):b[0], mudaFecha?Math.min(src.hr[1],b[1]):b[1]]:null, fechado=!!src.fechado;
        if(hr&&hr[1]<=hr[0]){ fechado=true; hr=null; }   // nada do horário cabe na janela desta loja
        reg[k]={...((prev.mun||src.mun)?{mun:true}:{}), fechado, hr, def:true}; });
      salvar(); renderMes(); return; }
    if(tg.closest('[data-mlimpar]')){ const dom=tg.closest('[data-wcfg]')?.dataset.wcfg;if(!dom)return;limparEdicoesSemana(MES,cod,dom);salvar();renderMes();return; }
    const cell=tg.closest('[data-mcell]');
    if(cell) abrirPop(cell);
  });

  // Prévia explícita do destino antes de gravar. Nenhuma alteração no abrir ou cancelar.
  const replicaDialog=document.createElement('dialog');replicaDialog.className='replica-dialog';
  replicaDialog.setAttribute('aria-labelledby','replica-titulo');document.body.appendChild(replicaDialog);
  let replicaCtx=null;
  const rotuloDestino=x=>`Semana ${x.indice+1} · ${ddmm(x.dias[0])} a ${ddmm(x.dias[6])}`;
  function abrirReplica(cod,dom){
    const ds=semanasDoMes(MES).find(x=>iso(x[0])===dom);
    if(!ds||!porCod[cod]||!pronto)return;
    replicaCtx={mes:MES,cod,dom,versao:canon(doLoja(cod)),escolhidas:new Set()};
    replicaDialog.innerHTML=`<div class="replica-top"><h2 id="replica-titulo">Replicar escala</h2><button type="button" data-replica-cancel aria-label="Fechar">✕</button></div>
      <p><strong>${esc(porCod[cod].nome)}</strong> · ${NOMES_MES[+MES.split('-')[1]-1]}/${MES.slice(0,4)}</p>
      <fieldset><legend>Para onde deseja copiar?</legend>
      ${[['proxima','Próxima semana'],['mes','Mês inteiro'],['escolher','Escolher semanas']].map(([v,t])=>`<label><input type="radio" name="replicar-modo" value="${v}" ${v==='proxima'&&destinosReplica(MES,dom,v).length?'checked':''} ${(v==='escolher'||destinosReplica(MES,dom,v).length)?'':'disabled'}> ${t}</label>`).join('')}
      </fieldset><div class="replica-destinos" data-replica-destinos></div>
      <p class="replica-nota">A cópia altera apenas as semanas indicadas, no mês mostrado. Feriados e ausências são preservados; as cópias continuam editáveis.</p>
      <label class="replica-confirmacao"><input type="checkbox" data-replica-confirma> Confirmo substituir as escalas das semanas marcadas com “Recebe cópia”.</label>
      <p class="replica-erro" role="alert" hidden></p><div class="replica-acoes"><button type="button" data-replica-cancel>Cancelar</button><button type="button" class="esc-replicar" data-replica-aplicar disabled>Replicar escala</button></div>`;
    atualizarReplica();replicaCtx.versao=canon(doLoja(cod));replicaDialog.showModal();
  }
  function destinosEscolhidos(c,modo){
    return modo==='escolher'?destinosReplica(c.mes,c.dom,'mes').filter(x=>c.escolhidas.has(x.dom)):destinosReplica(c.mes,c.dom,modo);
  }
  function atualizarReplica(){
    const escolha=replicaDialog.querySelector('input[name="replicar-modo"]:checked:not(:disabled)'),c=replicaCtx;
    if(!c)return;
    const destinos=escolha?destinosEscolhidos(c,escolha.value):[];
    const box=replicaDialog.querySelector('[data-replica-destinos]'), check=replicaDialog.querySelector('[data-replica-confirma]');
    // Mostra TODAS as semanas da competência; a origem aparece no lugar correto.
    // Próxima semana em outra competência é mostrada separadamente.
    const todas=semanasDoMes(c.mes).map((dias,indice)=>({mes:c.mes,dom:iso(dias[0]),dias,indice}));
    const chave=x=>x.mes+'|'+x.dom, selecionadas=new Set(destinos.map(chave));
    const externas=destinos.filter(x=>x.mes!==c.mes);
    const linha=x=>{
      const origem=x.mes===c.mes&&x.dom===c.dom, copiar=selecionadas.has(chave(x));
      const estado=origem?'origem':copiar?'destino':'intacta';
      const status=origem?'Original · não muda':copiar?'Recebe cópia':'Sem alteração';
      const seletor=escolha?.value==='escolher'&&!origem?`<input type="checkbox" data-escolher-replica="${x.dom}" aria-label="Copiar para Semana ${x.indice+1}" ${copiar?'checked':''}>`:'';
      return `<li class="replica-linha ${estado}" data-replica-semana="${x.dom}" data-replica-estado="${estado}"><label>${seletor}<span>${esc(rotuloDestino(x))}</span></label><span class="replica-status">${status}</span></li>`;
    };
    box.innerHTML=`<strong>${todas.length} semanas no mês · ${destinos.length} ${destinos.length===1?'cópia':'cópias'}</strong><ul>${todas.map(linha).join('')}</ul>${externas.length?`<div class="replica-mes">${NOMES_MES[+externas[0].mes.split('-')[1]-1]}/${externas[0].mes.slice(0,4)}</div><ul>${externas.map(linha).join('')}</ul>`:''}`;
    replicaDialog.querySelector('[data-replica-aplicar]').disabled=!destinos.length||!check.checked;
  }
  replicaDialog.addEventListener('change',e=>{
    if(e.target.dataset.escolherReplica){
      const dom=e.target.dataset.escolherReplica;
      if(e.target.checked)replicaCtx.escolhidas.add(dom);else replicaCtx.escolhidas.delete(dom);
      replicaDialog.querySelector('[data-replica-confirma]').checked=false;atualizarReplica();
      replicaDialog.querySelector(`[data-escolher-replica="${dom}"]`)?.focus();
    }else{if(e.target.name==='replicar-modo')replicaDialog.querySelector('[data-replica-confirma]').checked=false;atualizarReplica();}
  });
  replicaDialog.addEventListener('click',e=>{
    if(e.target.closest('[data-replica-cancel]')){replicaDialog.close();return;}
    if(!e.target.closest('[data-replica-aplicar]'))return;
    const c=replicaCtx,sel=replicaDialog.querySelector('input[name="replicar-modo"]:checked:not(:disabled)');
    if(!c||!sel||!replicaDialog.querySelector('[data-replica-confirma]').checked)return;
    const erro=replicaDialog.querySelector('.replica-erro');
    if(!pronto||conflitosExtra.has(String(c.cod))||canon(doLoja(c.cod))!==c.versao){erro.textContent='A escala mudou enquanto esta janela estava aberta. Feche e confira antes de replicar.';erro.hidden=false;return;}
    const destinos=destinosEscolhidos(c,sel.value);if(!destinos.length)return;
    const antes=clone(doLoja(c.cod));
    try{
      // Materializa os cabeçalhos equivalentes antes de copiar. O desfazer pode
      // restaurar os valores sem apagar chaves protegidas pelo gatilho do banco.
      destinos.forEach(x=>editarSemana(x.mes,c.cod,x.dom));
      const base=clone(doLoja(c.cod).mensal);
      copiarEscalaCompleta(c.mes,c.cod,c.dom,destinos);
      const posterior=clone(doLoja(c.cod).mensal);
      const mudancas=diferencasReplica(base,posterior);
      ultimaReplica.set(String(c.cod),{destinos,mudancas,origem:c.dom});
    }
    catch(err){poeLoja(c.cod,antes);erro.textContent=err.message;erro.hidden=false;return;}
    replicaDialog.close();salvar();renderMes();
  });
  // Diferenças por caminho, não restauração da loja inteira. Arrays são
  // tratados como valores para não reordenar registros dos apoios.
  const igualReplica=(a,b)=>(a===undefined)===(b===undefined)&&canon(a)===canon(b);
  function diferencasReplica(antes,depois,caminho=[],saida=[]){
    if(igualReplica(antes,depois))return saida;
    const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
    if((obj(antes)&&obj(depois))||(Array.isArray(antes)&&Array.isArray(depois)&&antes.length===depois.length)){
      for(const k of new Set([...Object.keys(antes),...Object.keys(depois)]))
        diferencasReplica(antes[k],depois[k],[...caminho,k],saida);
    }else saida.push({caminho,antes:antes===undefined?undefined:clone(antes),depois:depois===undefined?undefined:clone(depois)});
    return saida;
  }
  function lerCaminho(obj,path){return path.reduce((v,k)=>v?.[k],obj);}
  function desfazerReplica(cod,confirmado){
    const chave=String(cod),undo=ultimaReplica.get(chave);
    if(!undo||!pronto||!porCod[cod])return;
    const atual=clone(doLoja(cod)), mensal=atual.mensal;
    if(conflitosExtra.has(chave)||undo.mudancas.some(x=>!igualReplica(lerCaminho(mensal,x.caminho),x.depois))){
      delete undo.confirmar;undo.erro='Não é possível desfazer com segurança: uma das escalas copiadas mudou. Seus ajustes foram preservados.';
      renderMes();return;
    }
    if(!confirmado){undo.confirmar=true;renderMes();return;}
    if(!undo.confirmar)return;
    for(const x of undo.mudancas){
      const pai=lerCaminho(mensal,x.caminho.slice(0,-1)), k=x.caminho.at(-1);
      if(x.antes===undefined)delete pai[k];else pai[k]=clone(x.antes);
    }
    // Somente os recursos versionados mudam; nomes, outras competências e lojas
    // continuam intactos. O mesmo CAS rejeita alterações remotas simultâneas.
    poeLoja(cod,atual);ultimaReplica.delete(chave);salvar();renderMes();
    aviso('Última cópia desfeita. Acompanhe o status de salvamento.');
  }
  function painelUltimaReplica(cod,mesAtual,mes){
    const undo=ultimaReplica.get(String(cod));
    if(!undo)return '';
    const semanas=new Map(), lojas=porCod[cod];
    // Reutiliza o cálculo desta competência, sem recalcular outras lojas.
    for(const w of mesAtual.semanas)semanas.set(mes+'|'+w.dom,w.weeks[0]||null);
    const porDom=(preferido,dom)=>{
      const comp=mesesVisiveis();
      const m=[preferido,...comp.filter(v=>v!==preferido)].find(v=>semanasDoMes(v).some(ds=>iso(ds[0])===dom));
      if(!m)return null;
      const chave=m+'|'+dom;if(semanas.has(chave))return semanas.get(chave);
      const dias=semanasDoMes(m),i=dias.findIndex(ds=>iso(ds[0])===dom);
      const eraMes=Object.hasOwn(ST.mensal,m),eraLoja=Object.hasOwn(ST.mensal[m]||{},cod),anterior=eraLoja?clone(ST.mensal[m][cod]):null;
      let wk;
      try{wk=montarSemana(m,lojas,dias[i],i,new Map()).weeks[0]||null;}
      finally{if(eraLoja)ST.mensal[m][cod]=anterior;else if(ST.mensal[m])delete ST.mensal[m][cod];if(!eraMes)delete ST.mensal[m];}
      semanas.set(chave,wk);return wk;
    };
    const dataAdj=(dom,n)=>{const d=new Date(dom+'T12:00:00');d.setDate(d.getDate()+n);return iso(d);};
    const domTrabalha=w=>new Set((w?.colabs||[]).filter(co=>co.place.DOM&&(co.work.has('DOM')||co.xd?.has('DOM'))).map(co=>co.id));
    const revisoes=undo.destinos.flatMap(x=>{
      const w=porDom(x.mes,x.dom);if(!w)return [{x,itens:['Horário inválido: confira o cabeçalho.']}];
      const itens=[],min=w.cfg.n>4?2:1;let diasCobertura=0;
      for(const d of ORDEM){
        const aberto=w.full[d]||w.extraR[d]||w.winR[d];if(!aberto)continue;
        const seg=w.colabs.filter(co=>co.place[d]&&(co.work.has(d)||co.xd?.has(d))).map(co=>[co.place[d].start,co.place[d].end]).concat(w.apo[d]||[]);
        const pontos=[...new Set([...aberto,...seg.flat().filter(t=>t>aberto[0]&&t<aberto[1])])].sort((a,b)=>a-b);
        if(pontos.slice(0,-1).some(t=>seg.filter(H=>H[0]<=t&&H[1]>t).length<min))diasCobertura++;
      }
      if(diasCobertura)itens.push(`Cobertura abaixo do mínimo em ${diasCobertura} ${diasCobertura===1?'dia':'dias'}.`);
      const carga=w.colabs.filter(co=>Math.abs(co.total-co.alvo)>1).length;
      if(carga)itens.push(`${carga} ${carga===1?'pessoa com carga':'pessoas com carga'} diferente da meta semanal.`);
      const atuais=domTrabalha(w),adj=[domTrabalha(porDom(x.mes,dataAdj(x.dom,-7))),domTrabalha(porDom(x.mes,dataAdj(x.dom,7)))];
      const domingos=[...atuais].filter(id=>adj.some(a=>a.has(id))).length;
      if(domingos)itens.push(`${domingos} ${domingos===1?'pessoa trabalha':'pessoas trabalham'} em domingos consecutivos.`);
      return itens.length?[{x,itens}]:[];
    });
    return `<div class="replica-resultado" data-replica-resultado><div class="replica-resultado-top"><strong>Última cópia: ${undo.destinos.length} ${undo.destinos.length===1?'semana':'semanas'}</strong><button type="button" class="replica-desfazer" data-desfazer-replica>Desfazer última cópia</button></div>${undo.confirmar?`<div class="replica-restaurar"><p>Restaurar as escalas anteriores à cópia? As outras alterações serão mantidas.</p><button type="button" class="replica-desfazer" data-cancelar-desfazer>Cancelar</button> <button type="button" class="esc-replicar" data-confirmar-desfazer>Confirmar</button></div>`: ''}${undo.erro?`<p class="replica-erro" role="alert">${esc(undo.erro)}</p>`:''}${revisoes.length?`<details open><summary>${revisoes.length} ${revisoes.length===1?'semana precisa':'semanas precisam'} de revisão</summary><ul>${revisoes.map(({x,itens})=>`<li><b>${esc(rotuloDestino(x))}</b>: ${itens.map(esc).join(' ')}</li>`).join('')}</ul></details>`:'<small>Sem alertas de cobertura, carga ou domingos nas semanas copiadas.</small>'}<small>Desfazer disponível nesta sessão. Confira o status de salvamento.</small></div>`;
  }
  // ── mini-menu do dia: folga/trabalho, aumentar horário, voltar ao automático ──
  const popEl=document.createElement('div'); popEl.className='m-pop'; popEl.hidden=true; document.body.appendChild(popEl);
  function fecharPop(){ const p=document.querySelector('.m-pop'); if(p&&!p.hidden){ p.hidden=true; p.innerHTML=''; } }
  function abrirPop(cell){
    const d=cell.dataset, key=d.mcell, trab=d.estado==='trab';
    let h=`<div class="m-pop-h"></div>`+(trab?`<button type="button" data-pop="folga">Marcar folga</button>`:`<button type="button" data-pop="trab">Marcar trabalho</button>`);
    if(trab&&!d.extra) h+=`<div class="m-pop-ext"><div class="m-pop-t">Mudar horário <small>(loja ${hhmm(+d.wi)}–${hhmm(+d.wf)})</small></div>
      <div class="m-pop-dica">Chegada e saída já com o intervalo. Para encurtar o dia, diminua; para aumentar, estique.</div>
      <label>Chega <input type="time" data-pi value="${hhmm(+d.ji)}"></label>
      <label>Sai <input type="time" data-pf value="${hhmm(+d.jf)}"></label>
      <button type="button" class="m-pop-ok" data-pop="ext">Aplicar horário</button><div class="m-pop-err" hidden></div></div>`;
    if(edicaoCelula('ovr',key)||edicaoCelula('ext',key)) h+=`<button type="button" data-pop="auto">Voltar ao automático</button>`;
    popEl.innerHTML=h; popEl.querySelector('.m-pop-h').textContent=d.rot;
    Object.assign(popEl.dataset,{key,oi:d.oi||'',of:d.of||'',wi:d.wi,wf:d.wf,ji:d.ji||'',jf:d.jf||'',tier:d.tier||'0',alm:d.alm||'60'});
    posicionar(cell);
  }
  function posicionar(alvo){
    popEl.hidden=false;
    const r=alvo.getBoundingClientRect(), pw=popEl.offsetWidth, ph=popEl.offsetHeight, vw=document.documentElement.clientWidth;
    let x=Math.max(8,Math.min(r.left,vw-pw-8)), y=r.bottom+4; if(y+ph>window.innerHeight-8&&r.top-ph-4>8) y=r.top-ph-4;
    popEl.style.left=(x+window.scrollX)+'px'; popEl.style.top=(y+window.scrollY)+'px';
  }
  // menu do cabeçalho do dia: horário da loja, aumento do time (+X para todos), feriado municipal
  function abrirPopDia(th,cod){
    const k=th.dataset.mhead, dt=new Date(k+'T12:00:00'), d=ORDEM[dt.getDay()], l=porCod[cod], base=baseDia(cfgSemana(MES,l,domDaData(k)),d);
    const o=diaEf(cod,k)||{}, esp=ESPECIAIS[k], F=o.hr||base, reg=diasMes(cod)[k];
    let h=`<div class="m-pop-h"></div>`;
    if(!base){   // dia em que a loja normalmente fecha: pode abrir como dia extra
      const X=(!o.fechado&&o.hr)?o.hr:null, sug=X||cfgSemana(MES,l,domDaData(k)).wd;
      h+=`<div class="m-pop-ext"><div class="m-pop-t">${X?'Horário da loja (dia extra)':'Abrir a loja neste dia'} <small>(normalmente fechada)</small></div>
        <label>Abre <input type="time" data-da value="${hhmm(sug[0])}"></label>
        <label>Fecha <input type="time" data-df value="${hhmm(sug[1])}"></label>
        <button type="button" class="m-pop-ok" data-dpop="loja">${X?'Aplicar horário':'Abrir a loja'}</button></div>`;
      if(X) h+=`<button type="button" data-dpop="todos">Escalar todo o time</button><button type="button" data-dpop="ninguem">Tirar todo o time</button>
        <button type="button" data-dpop="normal">Fechar a loja (voltar ao normal)</button>`;
    }
    else if(o.fechado) h+=`<button type="button" data-dpop="abrir">Abrir a loja neste dia</button>`;
    else {
      h+=`<div class="m-pop-ext"><div class="m-pop-t">Horário da loja neste dia <small>(normal ${hhmm(base[0])}–${hhmm(base[1])})</small></div>
        <label>Abre <input type="time" data-da value="${hhmm(F[0])}"></label>
        <label>Fecha <input type="time" data-df value="${hhmm(F[1])}"></label>
        <button type="button" class="m-pop-ok" data-dpop="loja">Aplicar horário da loja</button></div>
        <div class="m-pop-ext"><div class="m-pop-t">Aumentar carga do time <small>(até 12h por pessoa)</small></div>
        <label>Todos ganham <select data-dt>${[0,30,60,90,120,150,180,210,240].map(x=>`<option value="${x}" ${(o.time||0)===x?'selected':''}>${x?'+'+dur(x):'sem aumento'}</option>`).join('')}</select></label>
        <button type="button" class="m-pop-ok" data-dpop="time">Aplicar ao time</button></div>`;
      if(!esp&&!o.mun) h+=`<button type="button" data-dpop="mun">Marcar feriado municipal (loja fechada)</button>`;
    }
    if(o.mun) h+=`<button type="button" data-dpop="desmun">Desmarcar feriado municipal</button>`;
    if(reg&&base) h+=`<button type="button" data-dpop="normal">Voltar ao normal</button>`;
    h+=`<div class="m-pop-err" hidden></div>`;
    popEl.innerHTML=h; popEl.querySelector('.m-pop-h').textContent=`${l.nome} · ${d} ${ddmm(dt)}${esp?' · '+esp.nome:''}`;
    Object.assign(popEl.dataset,{dcod:cod,dk:k});
    posicionar(th);
  }
  // nome da pessoa (vale para todos os meses da loja)
  function abrirPopNome(el,cod){
    const id=el.dataset.nome, l=porCod[cod], ap=id.startsWith('ap'), atual=ap?(apSlots(cod)[+id.slice(2)].nome||''):((ST.nomes[cod]||{})[id]||'');
    popEl.innerHTML=`<div class="m-pop-h"></div><label class="m-pop-nome">Nome <input type="text" data-nmv maxlength="40" placeholder="${ap?'ex.: João (estoquista)':'ex.: Ana'}"></label>
      <button type="button" class="m-pop-ok" data-npop="salvar">Salvar nome</button>${atual?'<button type="button" data-npop="limpar">Limpar nome</button>':''}`;
    if(!ap){
      const limites=limiteMes(MES), aus=metaMes(MES,cod).ausencias[id]||[];
      popEl.innerHTML+=`<div class="m-pop-ext"><div class="m-pop-t">Ausência em ${MES}</div><label>Motivo <select data-austipo><option value="ferias">Férias</option><option value="banco">Folga de banco de horas</option></select></label>
        <label>De <input type="date" data-ausini min="${limites[0]}" max="${limites[1]}" value="${limites[0]}"></label>
        <label>Até <input type="date" data-ausfim min="${limites[0]}" max="${limites[1]}" value="${limites[1]}"></label>
        <button type="button" class="m-pop-ok" data-ausadd="1">Salvar ausência neste mês</button>
        <small>A escala cadastrada fica guardada. Durante o período, a pessoa não conta na cobertura.</small>
        ${aus.map((a,i)=>`<div class="aus-item">${nomeAusencia(a)} · ${a.inicio.slice(8)}/${a.inicio.slice(5,7)} a ${a.fim.slice(8)}/${a.fim.slice(5,7)} <button type="button" data-ausdel="${i}">Remover</button></div>`).join('')}
        <div class="m-pop-err" hidden></div></div>`;
    }
    popEl.querySelector('.m-pop-h').textContent=`${l.nome} · ${ap?`Apoio ${+id.slice(2)+1} (estoquista/ajudante)`:id==='1'?'Gerente':'C'+id}`;
    popEl.querySelector('[data-nmv]').value=atual;
    Object.assign(popEl.dataset,{ncod:cod,nid:id}); posicionar(el); popEl.querySelector('[data-nmv]').focus();
  }
  // horário do Apoio num dia (dia a dia)
  function abrirPopApoio(el,cod){
    const k=el.dataset.apdia, ai=+el.dataset.ap, val=(apSlots(cod)[ai].dias||{})[k], A=Array.isArray(val)?val:null, fol=val==='folga', wi=+el.dataset.wi, wf=+el.dataset.wf, v=A||[wi,Math.min(wf,wi+480)];
    const J=jornadaApoio(cod,ai,k,v);
    popEl.innerHTML=`<div class="m-pop-h"></div><div class="m-pop-t" style="color:#047857">Horário do apoio <small>(loja ${hhmm(wi)}–${hhmm(wf)})</small></div>
      <label>Entra <input type="time" data-api value="${hhmm(v[0])}"></label>
      <label>Sai <input type="time" data-apf value="${hhmm(v[1])}"></label>
      <label>Intervalo <select data-apiv>${[0,15,60,90,120].map(n=>`<option value="${n}" ${J.iv===n?'selected':''}>${n?txtIv(n):'Sem intervalo'}</option>`).join('')}</select></label>
      <label>Início do intervalo <input type="time" data-apivini value="${hhmm(J.pausaIni)}"></label>
      <small>Chegada e saída são mantidas. O intervalo não entra na carga e o apoio não conta na cobertura enquanto almoça.</small>
      <button type="button" class="m-pop-ok m-pop-ap" data-apop="ok">${A?'Aplicar horário':'Escalar o apoio'}</button>
      ${fol?'':'<button type="button" class="m-pop-fol" data-apop="folga">Marcar folga</button>'}
      ${val?`<button type="button" data-apop="tirar">${fol?'Tirar a folga':'Sem apoio neste dia'}</button>`:''}<div class="m-pop-err" hidden></div>`;
    popEl.querySelector('.m-pop-h').textContent=el.dataset.rot;
    Object.assign(popEl.dataset,{acod:cod,ak:k,aai:ai,awi:wi,awf:wf}); posicionar(el);
  }
  popEl.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.matches('[data-nmv]')) popEl.querySelector('[data-npop="salvar"]').click(); });
  popEl.addEventListener('click',e=>{
    const ausAdd=e.target.closest('[data-ausadd]'),ausDel=e.target.closest('[data-ausdel]');
    if(ausAdd||ausDel){
      const cod=+popEl.dataset.ncod,id=popEl.dataset.nid,r=metaMes(MES,cod),lista=r.ausencias[id]||[];
      if(ausDel){lista.splice(+ausDel.dataset.ausdel,1);if(!lista.length)delete r.ausencias[id];}
      else{
        const inicio=popEl.querySelector('[data-ausini]').value,fim=popEl.querySelector('[data-ausfim]').value,tipo=popEl.querySelector('[data-austipo]').value,lim=limiteMes(MES);
        const erro=!inicio||!fim||fim<inicio?'Informe um período válido.':inicio<lim[0]||fim>lim[1]?'O período deve ficar dentro deste mês.':lista.some(a=>inicio<=a.fim&&fim>=a.inicio)?'Já existe uma ausência nesse período. Remova ou ajuste a anterior.':'';
        if(erro){const er=popEl.querySelector('.m-pop-err');er.textContent=erro;er.hidden=false;return;}
        r.ausencias[id]=[...lista,{tipo,inicio,fim}].sort((a,b)=>a.inicio.localeCompare(b.inicio));
      }
      salvar();renderMes();return;
    }
    const nb=e.target.closest('[data-npop]');
    if(nb){ const cod=+popEl.dataset.ncod, id=popEl.dataset.nid, v=(nb.dataset.npop==='salvar'?popEl.querySelector('[data-nmv]').value:'').trim().slice(0,40);
      if(id.startsWith('ap')){ const a=apNomeW(cod,+id.slice(2)); a.nome=v; }
      else { const ns=ST.nomes[cod]||(ST.nomes[cod]={}); if(v) ns[id]=v; else delete ns[id]; }
      salvar(); renderMes(); return; }
    const ab=e.target.closest('[data-apop]');
    if(ab){ const cod=+popEl.dataset.acod, k=popEl.dataset.ak, a=apSlotW(cod,+popEl.dataset.aai), ds=a.dias||(a.dias={});
      if(ab.dataset.apop==='tirar') delete ds[k];
      else if(ab.dataset.apop==='folga') ds[k]='folga';
      else { const i=toMin(popEl.querySelector('[data-api]').value||'x'), f=toMin(popEl.querySelector('[data-apf]').value||'x'), wi=+popEl.dataset.awi, wf=+popEl.dataset.awf;
        const msg=(isNaN(i)||isNaN(f)||f<=i)?'A saída precisa ser depois da entrada.':(i<wi||f>wf)?`Fica fora do horário da loja (${hhmm(wi)}–${hhmm(wf)}).`:(f-i>MAX_DIA_EXT)?'Máximo de 12h no dia.':'';
        if(msg){ const er=popEl.querySelector('.m-pop-err'); er.textContent=msg; er.hidden=false; return; }
        const duracao=+popEl.querySelector('[data-apiv]').value,inicio=toMin(popEl.querySelector('[data-apivini]').value||'x');
        if(duracao&&(isNaN(inicio)||inicio<i||inicio+duracao>f||duracao>=f-i)){const er=popEl.querySelector('.m-pop-err');er.textContent='O intervalo precisa caber entre a entrada e a saída.';er.hidden=false;return;}
        const liquido=f-i-duracao;
        if((liquido>360&&duracao<60)||(liquido>240&&duracao<15)){const er=popEl.querySelector('.m-pop-err');er.textContent=liquido>360?'Para mais de 6h de trabalho, escolha intervalo de 1h a 2h.':'Para mais de 4h de trabalho, escolha ao menos 15min de intervalo.';er.hidden=false;return;}
        ds[k]=[i,f]; const r=metaMes(MES,cod); (r.apoioPausas[popEl.dataset.aai]||(r.apoioPausas[popEl.dataset.aai]={}))[k]={duracao,inicio:duracao?inicio:null}; }
      salvar(); renderMes(); return; }
    const db=e.target.closest('[data-dpop]');
    if(db){ const cod=+popEl.dataset.dcod, k=popEl.dataset.dk, act=db.dataset.dpop, regs=diasMes(cod), prev=regs[k]||{};
      if(act==='abrir') regs[k]={...prev,fechado:false,mun:false,def:true};
      else if(act==='mun') regs[k]={...prev,mun:true,fechado:true,def:true};
      else if(act==='desmun'||act==='normal') delete regs[k];
      else if(act==='todos'||act==='ninguem'){   // dia extra: escala ou tira todo o time de uma vez
        const dt=new Date(k+'T12:00:00'), dSem=ORDEM[dt.getDay()], dom=iso(new Date(dt.getFullYear(),dt.getMonth(),dt.getDate()-dt.getDay(),12));
        for(let id=1; id<=cfgSemana(MES,porCod[cod],dom).n; id++){ const key=`${MES}|${cod}|${dom}|${id}|${dSem}`; gravarCelula('ovr',key,act==='todos'?'trab':undefined); } }
      else if(act==='time'){ const x=+popEl.querySelector('[data-dt]').value; const nv={...prev}; if(x) nv.time=x; else delete nv.time; regs[k]=nv; }
      else { const a=toMin(popEl.querySelector('[data-da]').value||'x'), f=toMin(popEl.querySelector('[data-df]').value||'x');
        if(isNaN(a)||isNaN(f)||f<=a){ const er=popEl.querySelector('.m-pop-err'); er.textContent='O fechamento precisa ser depois da abertura.'; er.hidden=false; return; }
        regs[k]={...prev,fechado:false,hr:[a,f],def:true}; }
      salvar(); renderMes(); return; }
    const b=e.target.closest('[data-pop]'); if(!b)return;
    const P=popEl.dataset, key=P.key, act=b.dataset.pop;
    if(act==='folga'){ gravarCelula('ovr',key,'folga');gravarCelula('ext',key,undefined); }
    else if(act==='trab') gravarCelula('ovr',key,'trab');
    else if(act==='auto'){ gravarCelula('ovr',key,undefined);gravarCelula('ext',key,undefined); }
    else { const i=toMin(popEl.querySelector('[data-pi]').value||'x'), f=toMin(popEl.querySelector('[data-pf]').value||'x'), wi=+P.wi, wf=+P.wf;
      const A=+P.alm||60, Lp=f-i, L=Lp>=A+361?Lp-A:Lp>=256?Math.min(Lp-15,360):Math.min(Lp,240);   // tira o intervalo: o que sobra é hora trabalhada
      const msg=(isNaN(i)||isNaN(f))?'Preencha a chegada e a saída.'
        :(f<=i)?'A saída precisa ser depois da chegada.'
        :(i<wi||f>wf)?`Fica fora do horário da loja (${hhmm(wi)}–${hhmm(wf)}).`
        :(i===+P.ji&&f===+P.jf)?'Escolha um horário diferente do atual.'
        :(L>MAX_DIA_EXT)?'Máximo de 12h trabalhadas no dia (8h + 2h de banco de horas + 2h de hora extra).':'';
      if(msg){ const er=popEl.querySelector('.m-pop-err'); er.textContent=msg; er.hidden=false; return; }
      gravarCelula('ext',key,(+P.tier===0)?[i,i+L]:[f-L,f]); }   // T1: intervalo no fim; demais: no começo
    salvar(); renderMes(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') fecharPop(); });

  // ── filtro: supervisora → lojas dela (opcional) → Filtrar ──
  const aviso=t=>{ const m=document.getElementById('mPdfMsg'); if(m){ m.textContent=t; m.hidden=!t; } };
  function lojasDoFiltro(){
    const sel=document.getElementById('selSupMes'), box=document.getElementById('mLojas'); if(!sel||!box)return;
    const sup=sel.value; if(!sup){ box.hidden=true; box.innerHTML=''; return; }
    const ls=sup==='*'?LOJAS_ESC:LOJAS_ESC.filter(l=>l.sup===sup), marc=FIL.sup===sup?FIL.lojas:[];
    box.innerHTML=`<div class="m-lj-tit">Lojas ${sup==='*'?'':'de '+sup+' '}(opcional — sem marcar nenhuma, mostra todas):</div>`+
      ls.map(l=>`<label class="m-chip"><input type="checkbox" value="${l.cod}" ${marc.includes(l.cod)?'checked':''}> ${l.nome}</label>`).join('');
    box.hidden=false; }
  document.getElementById('selSupMes').addEventListener('change',()=>{ aviso(''); lojasDoFiltro(); });
  document.getElementById('btnFiltrar').addEventListener('click',()=>{
    const sup=document.getElementById('selSupMes').value;
    if(!sup){ aviso('Escolha a supervisora antes de filtrar.'); return; }
    FIL={sup,lojas:[...document.querySelectorAll('#mLojas input:checked')].map(x=>+x.value)}; aviso(''); renderMes(); });

  // ── exportar a escala filtrada em PDF (jsPDF + autoTable, carregados só na hora) ──
  const carregar=src=>new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=()=>ko(new Error('sem conexão com a biblioteca de PDF')); document.head.appendChild(s); });
  const trabNoDia=(co,d)=>co.work.has(d)||!!(co.xd&&co.xd.has(d));   // inclui dia extra (loja aberta num dia em que normalmente fecha)
  function textoCel(wk,co,d){ if(co.aus&&co.aus[d])return nomeAusencia(co.aus[d]); if(!wk.winR[d]&&!wk.extraR[d]) return wk.fechadoPor[d]==='fer'?'Feriado':'Fechado'; if(!trabNoDia(co,d)) return 'Folga';
    const J=jornada(co,d,wk); return `T${(co.tier[d]||0)+1}${co.ext[d]?' (aumento)':co.cut&&co.cut[d]?' (encurtado)':''}${J.iv?' - int. '+txtIv(J.iv):''}\n${hhmm(J.ini)}-${hhmm(J.fim)}`; }
  function tipoCel(wk,co,d){ if(co.aus&&co.aus[d])return co.aus[d].tipo; if(!wk.winR[d]&&!wk.extraR[d]) return wk.fechadoPor[d]==='fer'?'fer':'fech'; if(!trabNoDia(co,d)) return 'folga'; return co.ext[d]?'ext':'t'+Math.min(2,co.tier[d]||0); }
  function gerarPdf(lojas){
    const {jsPDF}=window.jspdf, doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
    const [a,mm]=MES.split('-').map(Number), nome=`${NOMES_MES[mm-1]}/${a}`, jan=r=>r?`${hhmm(r[0])}-${hhmm(r[1])}`:'fechado';
    const FUNDO={ferias:[224,231,255],banco:[254,243,199],t0:[232,245,233],t1:[227,242,253],t2:[255,243,224],folga:[253,236,234],fer:[192,57,43],fech:[236,239,241],ext:[237,231,246]};
    const TXT={ferias:[55,48,163],banco:[146,64,14],t0:[27,94,32],t1:[13,71,161],t2:[230,81,0],folga:[198,40,40],fer:[255,255,255],fech:[120,144,156],ext:[91,33,182]};
    lojas.forEach((l,li)=>{
      if(li) doc.addPage();   // cada loja começa numa página nova
      const r=montarMes(MES,l), c=r.c;
      doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(26,74,138);
      doc.text(`${l.nome} - Escala 5x2 (42h) - ${nome}`,10,12);
      doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(90,90,90);
      doc.text(`Supervisora: ${l.sup}  |  ${c.n} colaboradores como referencia mensal  |  G = gerente, T1 = abertura, T2 = fechamento, roxo = aumento de carga`,10,17);
      doc.text(`Horario de cada dia = chegada e saida, ja com o intervalo (ate 4h sem; 4h a 6h 15 min; acima de 6h almoco indicado por semana). O intervalo nao conta nas 42h.`,10,21);
      let y=27;
      if(r.err.length){ doc.text(r.err.join(' '),10,y); return; }
      r.semanas.forEach(week=>{
        if(week.err.length){if(y>180){doc.addPage();y=12;}doc.text(`Semana ${week.w+1}: ${week.err.join(' ')}`,10,y);y+=8;return;}
        const wk=week.weeks[0], c=wk.cfg;
        const temEsp=wk.dias.some(dt=>ESPECIAIS[iso(dt)]);   // cabeçalho com nome do feriado fica mais alto
        const apsP=apSlots(l.cod,MES), apD=wk.apo||{}, apUsa=apsP.map((a,ai)=>wk.dias.some(dt=>(a.dias||{})[iso(dt)])).map((u,ai)=>u?ai:-1).filter(ai=>ai>=0);   // só sai no PDF o apoio escalado na semana
        if(y+(wk.colabs.length+2+apUsa.length)*7.8+(temEsp?20:16)>198&&y>30){ doc.addPage(); y=12; }   // a semana não quebra entre páginas
        let tit=`Semana ${wk.w+1}: ${ddmm(wk.dias[0])} a ${ddmm(wk.dias[6])}`;
        if(c.sun){ const nc=[...wk.ws].filter(x=>x!==1).length; tit+=wk.ws.has(1)?` - Domingo: gerente + ${nc} consultora(s)`:` - Domingo: ${nc} consultora(s)`; }
        doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(26,74,138); doc.text(tit,10,y);
        doc.setFont('helvetica','normal');doc.setFontSize(8);
        doc.text(`${c.n} colaboradores | Seg-Sex ${jan(c.wd)} | Sab ${jan(c.sat)} | Dom ${jan(c.sun)} | Almoco ${txtIv(wk.alm)} | Apoio ${txtIv(almApoioDe(l.cod,MES,wk.dom))}`,10,y+4);
        const head=[['Colab.',...wk.dias.map((dt,i)=>{ const k=iso(dt), e=ESPECIAIS[k], o=diaEf(l.cod,k)||{}, b=baseDia(c,ORDEM[i]);
          const hr=!o.fechado&&o.hr&&(!b||o.hr[0]!==b[0]||o.hr[1]!==b[1])?`\nloja ${hhmm(o.hr[0])}-${hhmm(o.hr[1])}${b?'':' (extra)'}`:'', tx=b&&!o.fechado&&o.time?`\ntime +${dur(o.time)}`:'';
          return `${ORDEM[i]} ${ddmm(dt)}${e?'\n'+e.nome:''}${hr}${tx}`; }),'Carga']];
        const NM=ST.nomes[l.cod]||{};
        const body=wk.colabs.map(co=>[(co.ger?'G':'C'+co.id)+(NM[co.id]?' '+NM[co.id]:co.ger?' (gerente)':''),...ORDEM.map(d=>textoCel(wk,co,d)),
          dur(co.total)+(co.extra?`\n+${dur(co.extra)} aumento`:'')+(co.menos?`\n-${dur(co.menos)} encurtado`:'')+(!co.extra&&!co.menos&&co.alvo<SEM_CHEIA?`\nmeta ${dur(co.alvo)}`:'')]);
        apUsa.forEach(ai=>{ const a=apsP[ai], H=wk.dias.map(dt=>(a.dias||{})[iso(dt)]);
          body.push([`Apoio ${ai+1}`+(a.nome?' '+a.nome:''),...ORDEM.map((d,i)=>!(wk.winR[d]||wk.extraR[d])?'Fechado':Array.isArray(H[i])?`APOIO
${hhmm(H[i][0])}-${hhmm(H[i][1])}\nintervalo ${txtIv(jornadaApoio(l.cod,ai,iso(wk.dias[i]),H[i],MES).iv)||'sem'}`:H[i]==='folga'?'Folga':'-'),dur(H.reduce((t,A,i)=>t+(Array.isArray(A)?jornadaApoio(l.cod,ai,iso(wk.dias[i]),A,MES).liquido:0),0))]); });
        body.push(['Equipe',...ORDEM.map(d=>(wk.winR[d]||wk.extraR[d])?String(wk.colabs.filter(co=>trabNoDia(co,d)).length)+(apD[d]?` +${contarApoios(apD[d])} apoio`:''):'-'),'']);
        doc.autoTable({startY:y+6, head, body, theme:'grid', margin:{left:10,right:10},
          styles:{fontSize:7,cellPadding:1.1,halign:'center',valign:'middle',lineColor:[213,223,240],lineWidth:.1,textColor:[30,45,69]},
          headStyles:{fillColor:[26,74,138],textColor:255,fontStyle:'bold'},
          columnStyles:{0:{halign:'left',fontStyle:'bold',cellWidth:30},8:{cellWidth:26,fontStyle:'bold'}},
          didParseCell:h=>{ const ci=h.column.index;
            if(h.section==='head'&&ci>=1&&ci<=7){ const e=ESPECIAIS[iso(wk.dias[ci-1])]; if(e&&e.fer) h.cell.styles.fillColor=[192,57,43]; return; }
            if(h.section!=='body'||ci<1||ci>7) return;
            const co=wk.colabs[h.row.index];
            if(!co&&h.row.index<wk.colabs.length+apUsa.length){ if(/^APOIO/.test(String(h.cell.raw))){ h.cell.styles.fillColor=[209,250,229]; h.cell.styles.textColor=[4,120,87]; h.cell.styles.fontStyle='bold'; } else if(h.cell.raw==='Folga'){ h.cell.styles.fillColor=FUNDO.folga; h.cell.styles.textColor=TXT.folga; } return; }
            if(!co){ h.cell.styles.fillColor=[240,244,255]; h.cell.styles.fontStyle='bold'; return; }
            const t=tipoCel(wk,co,ORDEM[ci-1]); h.cell.styles.fillColor=FUNDO[t]; h.cell.styles.textColor=TXT[t]; } });
        y=doc.lastAutoTable.finalY+7;
      });
    });
    const n=doc.getNumberOfPages();
    for(let i=1;i<=n;i++){ doc.setPage(i); doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(150,150,150);
      doc.text(`Sfera Multifranquias - Escala 5x2 42h - ${nome} - pagina ${i} de ${n}`,287,205,{align:'right'}); }
    return doc;
  }
  async function exportarPdf(){
    const btn=document.getElementById('btnPdf'), lojas=lojasFiltradas(); if(!lojas.length) return;
    btn.disabled=true; aviso('Gerando o PDF…');
    try{
      if(!window.jspdf) await carregar('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      if(!window.jspdf.jsPDF.API.autoTable) await carregar('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
      const doc=gerarPdf(lojas), [a,mm]=MES.split('-').map(Number);
      const arq=`Escala ${NOMES_MES[mm-1]} ${a} - ${FIL.sup==='*'?'Todas':FIL.sup}${lojas.length===1?' - '+lojas[0].nome:''}.pdf`;
      if(window.claude&&window.claude.use){ const dl=await window.claude.use('downloads');
        if(!dl) aviso('Exportar PDF não está disponível nesta visualização.');
        else { await dl.save({filename:arq,data:doc.output('blob')}); aviso(`PDF salvo: ${arq}`); } }
      else { doc.save(arq); aviso(`PDF gerado: ${arq}`); }   // arquivo aberto fora do claude.ai
    }catch(e){ const c=e&&e.code;
      aviso(c==='declined'?'Download cancelado.'
        :(c==='unavailable'||c==='not_granted'||c==='capability_disabled'||c==='capability_removed')?'Exportar PDF não está disponível nesta visualização.'
        :c==='rate_limited'?'Já há um download aguardando sua confirmação.'
        :`Não foi possível gerar o PDF (${(e&&e.message)||e}).`); }
    btn.disabled=!lojasFiltradas().length; }
  document.getElementById('btnPdf').addEventListener('click',exportarPdf);

  window.abrirMes=k=>{ if(MES!==k)SEMANA=0; MES=k; window.nav('mes');
    document.querySelectorAll('.sb-mes').forEach(x=>x.classList.toggle('on',x.dataset.mes===k));
    document.querySelectorAll('.sb-item').forEach(x=>x.classList.remove('on'));
    renderMes(); window.scrollTo(0,0); };
  const _nvM=window.nav;
  window.nav=function(id,el){ _nvM(id,el);
    if(el){ document.querySelectorAll('.sb-item').forEach(x=>x.classList.remove('on')); el.classList.add('on'); }
    if(id!=='mes') document.querySelectorAll('.sb-mes.on').forEach(x=>x.classList.remove('on')); };
  window.renderMes=renderMes;

  const heatDialog = document.getElementById('dayHeat');
  const heatDays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const heatDateFormat = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC'});
  const salesDateFormat = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  const heatNumber = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:2});
  const heatCurrency = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
  const heatPercent = new Intl.NumberFormat('pt-BR', {style:'percent', maximumFractionDigits:2});
  let heatSelection;
  let dailyNetSales = new Map();
  let vendasRecorte = '';
  let vendasPedido = 0;

  function parseHeatDate(value){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+date) && date.toISOString().slice(0,10) === value ? date : null;
  }

  function vendasLy(store, key){
    const date = dataLy(parseHeatDate(key));
    const lyKey = date.toISOString().slice(0,10);
    const future = dataDeVendaFutura(lyKey);
    return {date, future, value:future ? undefined : dailyNetSales.get(`${store}|${lyKey}`)};
  }

  function dataDeVendaFutura(key){
    return key > salesDateFormat.format(new Date());
  }

  function dataLy(date){
    const ly = new Date(+date);
    ly.setUTCDate(ly.getUTCDate()-364);
    return ly;
  }

  function rotuloLy(value){
    return value == null ? 'LY —' : `LY ${heatCurrency.format(value)}`;
  }

  function atualizarLyNaEscala(){
    document.querySelectorAll('#cMes [data-day-ly]').forEach(label => {
      const {value} = vendasLy(label.closest('[data-mcod]').dataset.mcod, label.dataset.dayLy);
      label.textContent = rotuloLy(value);
      label.toggleAttribute('data-missing', value == null);
    });
  }

  function exibirVendas(sales){
    dailyNetSales = sales;
    atualizarLyNaEscala();
    if(heatDialog.open) renderHeatDialog();
  }

  async function lerVendas(lojas, inicio, fim){
    const vendas = [];
    const page = 400;
    const key = date => date.toISOString().slice(0,10);
    for(let offset=0;;offset+=page){
      const {data,error} = await SB.from('escala_vendas_dia')
        .select('cod_loja,data,receita_liquido_menos_troca').in('cod_loja',lojas)
        .gte('data',key(inicio)).lte('data',key(fim))
        .order('cod_loja').order('data').range(offset,offset+page-1);
      if(error) throw error;
      vendas.push(...data);
      if(data.length<page) return vendas;
    }
  }

  async function carregarVendas(){
    const lojas = lojasFiltradas().map(l => l.cod);
    const chave = SB && lojas.length ? `${MES}|${lojas.join(',')}` : '';
    if(chave === vendasRecorte) return;
    vendasRecorte = chave;
    const pedido = ++vendasPedido;
    exibirVendas(new Map());
    const estado = document.getElementById('estadoVendas');
    if(!chave){ estado.textContent = ''; return; }
    estado.textContent = 'Carregando LY…';
    const semanas = semanasDoMes(MES);
    const inicio = parseHeatDate(iso(semanas[0][0]));
    const fim = parseHeatDate(iso(semanas.at(-1)[6]));
    try{
      const periodos = await Promise.all([lerVendas(lojas,inicio,fim), lerVendas(lojas,dataLy(inicio),dataLy(fim))]);
      if(pedido !== vendasPedido) return;
      const vendas = periodos.flat();
      exibirVendas(new Map(vendas.map(r => [`${r.cod_loja}|${r.data}`, Number(r.receita_liquido_menos_troca)])));
      estado.textContent = vendas.length ? '' : 'Sem vendas disponíveis para este filtro.';
    }catch(error){
      if(pedido !== vendasPedido) return;
      vendasRecorte = '';
      estado.textContent = 'LY indisponível. Clique em Filtrar para tentar novamente.';
    }
  }

  async function carregarMapaDeCalor(selecao){
    try{
      const ly = dataLy(selecao.date).toISOString().slice(0,10);
      const args = {loja:selecao.store.cod,data_ly:ly};
      let {data,error} = await SB.rpc('escala_mapa_calor_com_receita',args);
      // Não usar a RPC antiga nesta versão: ela soma vários tipos de receita.
      if(error) throw error;
      selecao.mapa = data;
    }catch(error){
      selecao.mapa = 'indisponivel';
    }
    if(heatDialog.open && heatSelection === selecao) renderHeatDialog();
  }

  function renderHeatProfile(mapa, ly, schedule){
    const target = document.getElementById('dayHeatHours');
    if(mapa === undefined){
      target.textContent = 'Carregando cupons por hora…';
      return;
    }
    if(mapa === 'indisponivel'){
      target.textContent = 'Não foi possível carregar o mapa de calor. Feche e tente abrir novamente.';
      return;
    }
    if(!mapa){
      target.textContent = 'Sem histórico por hora disponível para esta loja e dia da semana.';
      return;
    }
    const {exato:exact, dias:days, inicio:start, fim:end} = mapa;
    const hours = new Map(Object.entries(mapa.horas).map(([hour, value]) => [+hour, Number(value)]));
    const revenue = new Map(Object.entries(mapa.receita || {}).filter(([,v]) => v != null && Number.isFinite(Number(v))).map(([h,v]) => [+h,Number(v)]));
    const totalCupons = [...hours.values()].reduce((sum,v)=>sum+v,0);
    const keys = [...new Set([...hours.keys(),...revenue.keys()])];
    const first = schedule ? Math.floor(schedule[0]/60) : Math.min(...keys);
    const last = schedule ? Math.ceil(schedule[1]/60)-1 : Math.max(...keys);
    const peak = Math.max(0, ...keys.filter(hour => hour>=first && hour<=last && Number.isFinite(hours.get(hour))).map(hour => hours.get(hour)));
    const description = exact ? `Boletos (referência Bússola) registrados na data LY de ${heatDateFormat.format(ly)}.`
      : `Média de boletos por hora em ${days} dia(s) com vendas, de ${heatDateFormat.format(parseHeatDate(start))} a ${heatDateFormat.format(parseHeatDate(end))}. Sem detalhe por hora na data LY.`;
    const cells = [];
    const candidates = [];
    const labelHour = hour => `${String(hour).padStart(2,'0')}:00`;
    for(let hour = first; hour <= last; hour++){
      const value = hours.get(hour);
      const share = value != null && totalCupons > 0 ? heatPercent.format(value / totalCupons) : '—';
      const money = revenue.get(hour);
      const intensity = peak > 0 && value != null ? value / peak : 0;
      const background = value == null ? '#f0f2f6' : `hsl(213 68% ${96 - intensity * 62}%)`;
      const ink = intensity > .72 ? '#fff' : '#1e2d45';
      cells.push(`<div class="day-heat-cell" style="--cell-bg:${background};--cell-ink:${ink}">
        <span>${labelHour(hour)}</span><strong>${value == null ? '—' : heatNumber.format(value)} cupons</strong><span>${share} do total</span><small>${money == null ? '—' : heatCurrency.format(money)}</small></div>`);
      if(schedule && value != null && hour*60 >= schedule[0] && (hour+1)*60 <= schedule[1]){
        candidates.push({hour, value});
      }
    }
    candidates.sort((a,b) => a.value - b.value || a.hour - b.hour);
    const slots = candidates.slice(0,3).map(({hour}) => `${labelHour(hour)}–${labelHour(hour+1)}`).join(', ');
    const hoursLabel = schedule ? `Horário da escala: ${hhmm(schedule[0])}–${hhmm(schedule[1])}.` : 'Loja fechada na escala deste dia.';
    target.innerHTML = `<p>${description} ${hoursLabel}</p>
      <div class="day-heat-grid">${cells.join('')}</div><p>O percentual usa o total de boletos de todas as horas do dia/perfil disponível, inclusive as que não aparecem na jornada. ${exact?'Faturamento líquido − troca da data LY (fonte tipo 3; boletos tipo 4).':'Faturamento líquido − troca médio nos mesmos dias do perfil (fonte tipo 3; boletos tipo 4).'} “—” indica ausência de dado.</p>
      ${!mapa.receita ? '<p>Faturamento por hora ainda indisponível para este período.</p>' : ''}
      ${slots ? `<p><strong>Menor volume registrado:</strong> ${slots}. Use como referência para escalonar almoço e lanche, mantendo a cobertura.</p>` : ''}`;
  }

  function renderHeatDialog(){
    const {store, key, date, schedule, mapa} = heatSelection;
    const day = date.getUTCDay();
    const {date:ly, value:lyValue, future:lyFuture} = vendasLy(store.cod, key);
    const currentFuture = dataDeVendaFutura(key);
    const currentValue = currentFuture ? undefined : dailyNetSales.get(`${store.cod}|${key}`);
    const variation = currentValue == null || lyValue == null || lyValue === 0 ? null : currentValue / lyValue - 1;
    document.getElementById('dayHeatDate').textContent = `${store.nome} · ${heatDays[day]} · ${heatDateFormat.format(date)}`;
    document.getElementById('dayHeatSales').hidden = lyFuture;
    document.getElementById('dayHeatCurrentCard').hidden = currentFuture;
    document.getElementById('dayHeatVariationCard').hidden = currentFuture;
    document.getElementById('dayHeatCurrentLabel').textContent = currentFuture ? '' : heatDateFormat.format(date);
    document.getElementById('dayHeatLyLabel').textContent = lyFuture ? '' : `LY · ${heatDateFormat.format(ly)}`;
    document.getElementById('dayHeatCurrent').textContent = currentValue == null ? 'Sem dados' : heatCurrency.format(currentValue);
    document.getElementById('dayHeatLy').textContent = lyValue == null ? 'Sem dados' : heatCurrency.format(lyValue);
    document.getElementById('dayHeatVariation').textContent = variation == null ? '—' : heatPercent.format(variation);
    document.getElementById('dayHeatLyNote').textContent = currentFuture ? ''
      : currentValue == null || lyValue == null ? 'A variação precisa de valores para as duas datas.'
      : lyValue === 0 ? 'Variação indisponível com LY igual a zero.' : '';
    renderHeatProfile(mapa, ly, schedule);
    // As fontes de hora e dia são independentes: nunca distribuir diferenças entre horários.
    if(mapa?.exato && mapa.receita && lyValue!=null){
      const valores=Object.values(mapa.receita).filter(v=>v!=null&&Number.isFinite(Number(v)));
      if(valores.length){
        const total=Math.round(valores.reduce((acc,v)=>acc+Number(v),0)*100)/100;
        const diff=Math.round((total-lyValue)*100)/100;
        const aviso=document.createElement('p');
        aviso.className='day-heat-reconciliacao';
        aviso.textContent=Math.abs(diff)>0.01
          ? `A soma das horas disponíveis é ${heatCurrency.format(total)}; o LY diário é ${heatCurrency.format(lyValue)}. Diferença de ${heatCurrency.format(Math.abs(diff))} entre as fontes. Os valores não foram ajustados artificialmente.`
          : `Soma de todas as horas disponíveis (inclusive fora da escala): ${heatCurrency.format(total)}. Conferida com o LY diário.`;
        document.getElementById('dayHeatHours').append(aviso);
      }
    }
  }

  function abrirMapaDeCalor(store, {dayHeat:key, heatOpen, heatClose}){
    const schedule = heatOpen == null ? null : [+heatOpen, +heatClose];
    heatSelection = {store, key, date:parseHeatDate(key), schedule};
    renderHeatDialog();
    heatDialog.showModal();
    carregarMapaDeCalor(heatSelection);
  }

  document.querySelectorAll('[data-close-dialog]').forEach(button => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });
  document.addEventListener('visibilitychange', () => {
    if(document.hidden || !SB) return;
    vendasRecorte = '';
    carregarVendas();
  });
})();
};
