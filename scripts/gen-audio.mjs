#!/usr/bin/env node
// Gera os áudios das orações (masculino e feminino) via ElevenLabs.
// Os textos saem do próprio index.html, então não há divergência com o app.
//
// Uso:
//   ELEVENLABS_API_KEY=sk_...  \
//   ELEVEN_VOICE_F=<voiceId_feminina>  \
//   ELEVEN_VOICE_M=<voiceId_masculina>  \
//   node scripts/gen-audio.mjs
//
// Os arquivos vão para audio/f/<id>.mp3 e audio/m/<id>.mp3.
// Já existentes são pulados (rode de novo só gera o que falta).
// Troque o provedor em `synthesize()` se quiser usar outro TTS.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API_KEY = process.env.ELEVENLABS_API_KEY;
const VOICES = { f: process.env.ELEVEN_VOICE_F, m: process.env.ELEVEN_VOICE_M };
const MODEL = process.env.ELEVEN_MODEL || 'eleven_multilingual_v2';

if (!API_KEY) { console.error('Faltou ELEVENLABS_API_KEY'); process.exit(1); }

// Carrega PRAYERS e SETS do app (mesma fonte de verdade que a tela usa).
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<link\b[^>]*>/g, '');
const { window: w } = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://terco.local/',
  beforeParse(win) {
    win.SpeechSynthesisUtterance = function (t) { this.text = t; };
    win.speechSynthesis = { speaking: false, cancel() {}, getVoices: () => [], speak() {} };
  }
});
const PRAYERS = w.PRAYERS, SETS = w.SETS, LEARN = w.LEARN, VINT_LA = w.VINT_LA;
const ORDPT = ['Primeiro', 'Segundo', 'Terceiro', 'Quarto', 'Quinto'];

// Orações que aparecem como clipe (chave -> texto em PT).
const PRAYER_KEYS = ['sinal', 'pelosinal', 'oferecimento', 'credo', 'pai', 'ave', 'gloria', 'fatima', 'salve', 'gracas', 'anjo', 'defuntos'];
const clips = [];
for (const k of PRAYER_KEYS) {
  const t = PRAYERS[k] && PRAYERS[k].pt;
  if (t) clips.push({ id: k, text: t });
}
for (const sk of Object.keys(SETS)) {
  SETS[sk].items.forEach((m, d) => {
    let t = ORDPT[d] + ' mistério. ' + m.pt + '. ';
    if (m.med) t += m.med;
    clips.push({ id: `myst-${sk}-${d}`, text: t });
  });
}
console.log(`${clips.length} clipes por voz.`);

async function synthesize(text, voiceId, model = MODEL) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: { 'xi-api-key': API_KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.8 } })
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}

for (const g of ['f', 'm']) {
  const voiceId = VOICES[g];
  if (!voiceId) { console.log(`Pulando "${g}" (sem voiceId no env).`); continue; }
  const dir = path.join(ROOT, 'audio', g);
  fs.mkdirSync(dir, { recursive: true });
  for (const c of clips) {
    const out = path.join(dir, `${c.id}.mp3`);
    if (fs.existsSync(out)) { continue; }
    process.stdout.write(`  ${g}/${c.id} ... `);
    try {
      const buf = await synthesize(c.text, voiceId);
      fs.writeFileSync(out, buf);
      console.log(`${(buf.length / 1024).toFixed(0)} KB`);
    } catch (e) {
      console.log('ERRO ' + e.message);
    }
  }
}
// ---------------------------------------------------------------------------
// LATIM (pronúncia eclesiástica romana, lida por voz italiana nativa)
//
// O texto latino exibido no app não leva acento (é epigráfico). O que vai para
// o TTS é um "respelling" fonético: a mesma pronúncia, escrita de um jeito que
// a voz italiana lê como latim eclesiástico romano. Regras (quadro do Instituto
// Borborema / prof. Rafael Falcón): ae/oe=é; c/g diante de e,i=tche/dje; sc+e,i=
// sh; gn=nh; ti+vogal=tsi; qu=kw; x=ks; z=dz; r vibrante; ct/pt mantêm o [k]/[p];
// vogais sempre abertas; m/n finais e diante de consoante pronunciados (sem
// nasalizar). A voz italiana já resolve ce/ci, g, gn, sc, qu e s intervocálico
// nativamente; o respelling só força ct→kt, x→ks, ti→zi, æ→e, ch→c, th→t e marca
// a tônica das proparoxítonas (que o italiano, por padrão, jogaria na penúltima).
//
// Uso: ELEVEN_VOICE_LA=<voiceId_italiana> [ELEVEN_MODEL_LA=eleven_v3] node scripts/gen-audio.mjs
// Saída: audio/la/<id>.mp3 e audio/la/learn/<oração>/<n>.mp3. Os de latim são
// sempre regerados (sobrescritos); os de português continuam sendo pulados.

const VOICE_LA = process.env.ELEVEN_VOICE_LA;
const MODEL_LA = process.env.ELEVEN_MODEL_LA || 'eleven_v3';

const STRESS_LA = {
  dominus:'dóminus',domine:'dómine',domini:'dómini',dominum:'dóminum',
  spiritus:'spíritus',spiritu:'spíritu',spiritum:'spíritum',spiritui:'spíritui',
  grazia:'grázia',terzia:'térzia',ponzio:'pónzio',ekssules:'ékssules',
  misericordie:'misericórdie',misericordes:'misericórdes',genetriks:'génetriks',
  maksime:'máksime',indigent:'índigent',virgine:'vírgine',unikum:'únikum',
  eius:'éius',hodie:'hódie',debita:'débita',debitoribus:'debitóribus',libera:'líbera',
  inferos:'ínferos',dimittimus:'dimíttimus',catolikam:'católikam',secula:'sécula',
  anima:'ánima',animas:'ánimas',filius:'fílius',filii:'fílii',filium:'fílium',filio:'fílio',
  mysterio:'mystério',angelus:'ángelus',angelum:'ángelum',angeli:'ángeli',gabrielem:'gabriélem',
  magnificat:'magníficat',presepio:'presépio',pastoribus:'pastóribus',betlehem:'bétlehem',
  genzium:'génzium',nupzie:'núpzie',penitenziam:'peniténziam',evangelio:'evangélio',
  iakobo:'iákobo',ultima:'última',eucaristie:'eucarístie',calvariam:'calváriam',
  pondere:'póndere',apostolos:'apóstolos',corpore:'córpore',gloriam:'glóriam',gloria:'glória',
  oculos:'óculos',illos:'íllos',lakrimarum:'lakrimárum',populus:'pópulus',nomine:'nómine',
  perpetua:'perpétua',requiem:'réquiem',luceat:'lúceat',omnes:'ómnes',igne:'ígne',
  tertia:'térzia',pontio:'pónzio',opera:'ópera',
  peccatoribus:'peccatóribus',peccatorum:'peccatórum',mulieribus:'muliéribus',
  crucifiksio:'crucifíksio',canticum:'cánticum',agnitum:'ágnitum',puerum:'púerum',pueri:'púeri',
  dikserit:'díkserit',facite:'fácite',agite:'ágite',credite:'crédite',
};
const capLa = x => x.charAt(0).toUpperCase() + x.slice(1);

function latToIta(s) {
  s = s.replace(/æ/g,'e').replace(/Æ/g,'E').replace(/œ/g,'e').replace(/Œ/g,'E');
  s = s.replace(/mihi/g,'miki').replace(/Mihi/g,'Miki');
  s = s.replace(/ch/g,'c').replace(/Ch/g,'C');
  s = s.replace(/th/g,'t').replace(/Th/g,'T');
  s = s.replace(/ph/g,'f').replace(/Ph/g,'F');
  s = s.replace(/x/g,'ks').replace(/X/g,'Ks');
  s = s.replace(/ct/g,'kt').replace(/Ct/g,'Kt');
  s = s.replace(/([^stxSTX])([tT])i(?=[aeiouAEIOUàáèéìíòóùú])/g, (m,p) => p+'zi');
  s = s.replace(/[A-Za-zàáèéìíòóùúæœ]+/g, w => {
    const hit = STRESS_LA[w.toLowerCase()];
    if (hit) return (w[0] === w[0].toUpperCase()) ? capLa(hit) : hit;
    if (/[àáèéìíòóùú]/.test(w)) return w;
    const m = w.match(/^(.+?)([aeiou])([b-df-hj-np-tv-z]?)zio$/i);
    if (m) { const A = {a:'á',e:'é',i:'í',o:'ó',u:'ú'}; return m[1]+A[m[2]]+m[3]+'zio'; }
    return w;
  });
  return s.replace(/\s+/g,' ').trim();
}

// Monta os clipes de latim a partir dos mesmos textos `la` do app.
const latClips = [];
const FULL_LA = ['pelosinal','pai','ave','gloria','fatima','credo','salve','sinal','defuntos'];
for (const k of FULL_LA) {
  if (PRAYERS[k] && PRAYERS[k].la) latClips.push({ out: `${k}.mp3`, text: latToIta(PRAYERS[k].la) });
}
for (const k of Object.keys(LEARN || {})) {
  LEARN[k].phrases.forEach((p, i) => latClips.push({ out: `learn/${k}/${i}.mp3`, text: latToIta(p.la) }));
}
(VINT_LA || []).forEach((t, i) => latClips.push({ out: `vint-${i}.mp3`, text: latToIta(t) }));
for (const sk of Object.keys(SETS)) {
  SETS[sk].items.forEach((m, d) => {
    if (m.la) latClips.push({ out: `myst-${sk}-${d}.mp3`, text: latToIta(m.la + '. ' + (m.medLa || '')) });
  });
}

if (VOICE_LA) {
  console.log(`\n${latClips.length} clipes de latim (voz italiana ${VOICE_LA}, modelo ${MODEL_LA}).`);
  for (const c of latClips) {
    const out = path.join(ROOT, 'audio', 'la', c.out);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    process.stdout.write(`  la/${c.out} ... `);
    try {
      const buf = await synthesize('[slowly] ' + c.text, VOICE_LA, MODEL_LA);
      fs.writeFileSync(out, buf);
      console.log(`${(buf.length / 1024).toFixed(0)} KB`);
    } catch (e) {
      console.log('ERRO ' + e.message);
    }
  }
} else {
  console.log('\nPulando latim (defina ELEVEN_VOICE_LA com a voz italiana).');
}

console.log('Pronto. Commite a pasta audio/.');
