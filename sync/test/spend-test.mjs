// 記帳（build 27）的瀏覽器測試，不連網路。用法：node sync/test/spend-test.mjs   需要 playwright。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8');
async function open({ seed }) {
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.route('**/*', r => r.request().url() === 'http://localhost:8765/' ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await ctx.addInitScript(s => { if (!localStorage.getItem('goal.v1')) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.waitForFunction(() => window.__goal && !document.querySelector('#splash'), null, { timeout: 15000 }).catch(() => {});
  return { b, p, errs };
}
function seedState(days=70){
  let r=7; const rnd=()=>(r=(r*16807)%2147483647)/2147483647; const ev=[]; const now=Date.now();
  const ts=(d,hh)=>new Date(now-d*864e5-((new Date(now).getUTCHours()+8)%24-hh)*36e5).toISOString();
  const H=['water','exercise','paper','bass','chess','write'];
  for(let d=days;d>=0;d--){ if(d%11===5) continue; const n=d?3+Math.floor(rnd()*4):2;
    for(let i=0;i<n;i++) ev.push({id:`h${d}-${i}`,type:'habit',habit:H[Math.floor(rnd()*H.length)],ts:ts(d,d?9+i*2:0.02*i+((new Date(now).getUTCHours()+8)%24)-1),source:'manual'});
    if(d&&rnd()<.4) ev.push({id:`lc${d}`,type:'leetcode',ts:ts(d,20),problem:{id:100+d,slug:'p'+d,title:'Problem '+d,difficulty:['easy','medium','hard'][Math.floor(rnd()*3)],tags:['array']},verdict:'accepted',source:'manual',reviewer:'manual'});
    if(d&&d%9===0) ev.push({id:`w${d}`,type:'watch',ts:ts(d,22),day:ts(d,22).slice(0,10),media:'movie',title:'電影 '+d,rating:8,review:'這部片的節奏很好，角色的選擇讓人一直想到自己，最後的配樂也很喜歡，看完想了很久，會想再看一次。',words:42});
  }
  return {'goal.v1':JSON.stringify({events:ev,settings:{hideLinkTip:true}})};
}
let pass=0,fail=0; const ok=(n,c,i='')=>{c?pass++:fail++;console.log((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)))};
const {b,p,errs}=await open({seed:seedState()});
const S=()=>p.evaluate(()=>{const s=__goal.compute();return {xp:s.xp,bal:s.balance,e:{...s.expense,scored:[...s.expense.scored]},streak:s.streak,un:Object.keys(__goal.state.unlocked)}});
const ex=()=>p.evaluate(()=>__goal.state.events.filter(e=>e.type==='expense'));
const clear=()=>p.evaluate(()=>closeCelebration(true));
await clear();
const s0=await S();
await p.click('[data-act=spopen]'); ok('金額欄自動聚焦',await p.evaluate(()=>document.activeElement.name==='amount'));
await p.keyboard.type('120'); await p.keyboard.press('Enter'); ok('Enter 不會亂存',(await ex()).length===0);
await p.click('.spcats [value=food]'); let e=await ex(); ok('兩步存檔',e.length===1&&e[0].amount===120&&e[0].cat==='food',e);
const s1=await S(); ok('第一筆給分（含徽章代幣）',s1.xp-s0.xp===4&&s1.bal-s0.bal===3+20,[s0.xp,s1.xp,s1.bal-s0.bal]); await clear();
await p.click('#toasts button:has-text("再記一筆")').catch(()=>{}); ok('再記一筆',await p.locator('#spform').count()===1);
ok('已有帳就沒有「沒花錢」',!await p.locator('#spform [value=none]').isVisible());
await p.fill('[name=amount]','abc'); await p.click('.spcats [value=drink]'); ok('壞金額擋掉',(await ex()).length===1);
await p.fill('[name=amount]','１,０00'); await p.fill('[name=note]','<img src=x onerror=alert(1)>'); await p.click('.spcats [value=drink]');
e=await ex(); ok('全形和逗號',e[1]?.amount===1000,e); ok('第二筆不給分',(await S()).xp===s1.xp);
const pick=async(d,amt,cat)=>{await p.evaluate(d=>spOpen({day:d}),d); if(amt!=null)await p.fill('[name=amount]',String(amt)); await p.click(`#spform [value=${cat}]`);};
const days=await p.evaluate(()=>[1,2,20,40].map(n=>addDays(todayKey(),-n)));
await pick(days[0],null,'none'); ok('昨天沒花錢也給分',(await S()).xp===s1.xp+4);
await pick(days[1],300,'date'); ok('前天補記不給分',(await S()).xp===s1.xp+4);
await pick(days[2],5000,'home'); await pick(days[3],2222,'move');
await p.evaluate(()=>{render();document.querySelector('[data-tab=spend]').click()}); await p.waitForTimeout(200);
ok('備註沒有變成 HTML',await p.locator('#view img').count()===0);
await p.fill('#budgetform [name=budget]','15000'); await p.click('#budgetform button'); await p.waitForTimeout(200);
ok('預算存進設定',await p.evaluate(()=>__goal.state.settings.budget===15000&&validSettings({budget:15000}).budget===15000&&validSettings({budget:-1}).budget===undefined));
await clear(); await p.evaluate(()=>document.querySelector('#toasts').innerHTML='');
await p.click('[data-act=spcat][data-k=drink]'); ok('分類篩選',await p.locator('.splog li').count()===1);
await p.click('.spe'); await p.fill('[name=amount]','80'); await p.click('#spform .on'); e=await ex(); ok('編輯',e.some(x=>x.amount===80&&x.editedAt)&&e.length===6,e);
await p.click('.splog .btn-x'); ok('刪除',(await ex()).length===5);
await p.click('[data-act=spmon][data-d="1"]'); ok('上個月',(await p.textContent('.sptotal')).includes('2,222'));
const bad=await p.evaluate(()=>{const g={id:'e1',type:'expense',ts:nowISO(),day:todayKey(),amount:5,cat:'food'};return [g,{...g,amount:-1},{...g,amount:1.5},{...g,cat:'__proto__'},{...g,cat:'constructor'},{...g,amount:0},{...g,note:'x'.repeat(61)},{...g,day:'<b>'},{...g,cat:undefined}].map(x=>!!validEvent(x))});
ok('validEvent',JSON.stringify(bad)===JSON.stringify([true,...Array(8).fill(false)]),bad);
ok('AI / 貼上不能記帳',await p.evaluate(()=>{try{normalize({type:'expense',amount:5});return false}catch{return true}}));
// 預算守住徽章、連續 7 天
await p.evaluate(()=>{const mk=monthKey(1);for(let i=1;i<=21;i++){const d=`${mk}-${String(i).padStart(2,'0')}`;__goal.state.events.push({id:'x'+i,type:'expense',ts:d+'T12:00:00+08:00',day:d,amount:100,cat:'food'})} commit()});
const s2=await S(); ok('守住預算 + 連續 7 天徽章',s2.e.budgetKept===1&&s2.e.best>=7&&['e_7','e_budget'].every(x=>s2.un.includes(x)),s2.e);
await clear(); await p.reload(); await p.waitForTimeout(3500); ok('重新載入還在',(await ex()).length===26);
await clear(); await p.evaluate(()=>document.querySelector('[data-tab=shop]').click()); await p.locator('[data-act=redeem]:not([disabled])').first().click(); await clear(); await p.click('#toasts button:has-text("順便記帳")'); ok('兌換後順便記帳',(await p.inputValue('[name=note]')).length>0);
await p.keyboard.press('Escape'); ok('Esc 關掉',await p.locator('#spform').count()===0);
ok('沒有 JS 錯誤', !errs.length, errs);
console.log(`${pass} 項通過，${fail} 項失敗`); await b.close(); process.exit(fail ? 1 : 0);
