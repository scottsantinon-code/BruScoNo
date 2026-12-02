import {icon} from './icons.js';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const LOW_CREDIT=140;
const money=x=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(x),whole=x=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD',maximumFractionDigits:0}).format(x);
// Amy and Ella are paid in advance. net>0: household owes them; net<0: prepaid credit left.
export function payPosition(state,worker){
 const v=n=>state[n].filter(e=>e.workerId===worker&&!e.voided);
 const earned=v('timeEntries').reduce((n,e)=>n+e.hours*e.rate,0),expenses=v('expenses').reduce((n,e)=>n+e.amount,0),paid=v('payments').reduce((n,e)=>n+e.amount,0);
 const net=Math.round((earned+expenses-paid)*100)/100;
 return {earned,expenses,paid,net,credit:net<0?-net:0,owed:net>0?net:0,low:net>0||-net<LOW_CREDIT};
}
function payWords(p,name,self){
 if(p.owed>0)return {kind:'owed',short:'Owed',label:self?'Owed to you':'Owed to '+name,amount:money(p.owed),explain:self?'Your hours and expenses are more than you have been paid. Scott or Bruce will top you up.':`${name}'s hours and expenses are more than has been paid. Time to top up.`};
 if(p.credit>0)return {kind:p.low?'low':'credit',short:'Credit left',label:'Prepaid credit left',amount:money(p.credit),explain:p.low?(self?`Running low: under ${whole(LOW_CREDIT)} left. Scott or Bruce will top you up soon.`:`Running low: under ${whole(LOW_CREDIT)} left. Top-up due soon.`):(self?'You have been paid ahead. Each shift\'s hours and expenses come out of this.':`${name} has been paid ahead. Hours and expenses come out of this.`)};
 return {kind:'square',short:'All square',label:'All square',amount:money(0),explain:'Payments exactly cover hours and expenses.'};
}
const titles={addTimeForm:'Log hours',addExpenseForm:'Add an expense',addPaymentForm:'Record a payment'};
export function showPayHistory(view='payments'){
 $('paymentHistoryPanel').hidden=view!=='payments';$('workHistoryPanel').hidden=view!=='work';
 document.querySelectorAll('[data-pay-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.payView===view)));
}
export function setupMobile(switchTab){
 document.querySelectorAll('[data-icon]').forEach(n=>n.replaceChildren(icon(n.dataset.icon)));
 document.querySelector('.pay-actions').before(document.querySelector('.balance-card'));
 document.querySelectorAll('.account-menu').forEach(d=>d.addEventListener('keydown',e=>{if(e.key==='Escape')d.open=false;}));
 for(const [id,title] of Object.entries(titles)){
  const dialog=node('dialog',null,'entry-sheet');dialog.id='sheet-'+id;
  const head=node('div',null,'sheet-heading'),heading=node('h2',title);heading.id='title-'+id;head.append(heading);dialog.setAttribute('aria-labelledby',heading.id);
  const close=node('button',null,'btn-icon');close.append(icon('close'));close.type='button';close.setAttribute('aria-label','Close');close.onclick=()=>dialog.close();head.append(close);
  dialog.append(head,node('p','','sheet-person'));const error=node('p','','sheet-error');error.setAttribute('role','alert');dialog.append(error);const form=$(id);form.querySelectorAll('input').forEach(input=>{const label=node('label',input.getAttribute('aria-label')||input.placeholder,'field-label');input.before(label);label.append(input);});dialog.append(form);document.body.append(dialog);
  dialog.addEventListener('close',()=>{error.textContent='';if(id==='addTimeForm')$('timeCancelBtn').click();});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
 }
 document.querySelectorAll('[data-mobile-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.mobileTab));
 document.querySelectorAll('[data-sheet]').forEach(b=>b.onclick=()=>$( 'sheet-'+b.dataset.sheet).showModal());
 document.querySelectorAll('[data-pay-view]').forEach(b=>b.onclick=()=>showPayHistory(b.dataset.payView));
 $('workerSelect').addEventListener('change',()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
const brief=node('div',null,'shift-brief');brief.id='shiftBrief';document.querySelector('.shift-start').before(brief);
 const shop=node('button',null,'text-link shop-link');shop.id='homeShopLink';shop.type='button';shop.onclick=()=>switchTab('shopping');$('homeSpareTasks').after(shop);
 const pay=node('div',null,'home-pay');pay.id='homePay';shop.after(pay);
 const endHead=node('h3','End of shift','section-title end-shift');endHead.id='endShiftHeading';document.querySelector('.home-work-actions').before(endHead);
 const card=document.querySelector('.balance-card');const explain=node('p','','balance-explain');explain.id='balanceExplain';card.querySelector('.balance-amount').after(explain);
 card.querySelectorAll('.balance-breakdown>span').forEach((n,i)=>{n.firstChild.textContent=['Hours worked: ','Expenses: ','Paid so far: '][i];});
 $('homeDate').textContent=new Date().toLocaleDateString('en-AU',{timeZone:'Australia/Melbourne',weekday:'long',day:'numeric',month:'short'});
}
export function renderMobile({user,member,state,workerId,loaded,financialBusy,invalid,ready,validEntry,action,backend,switchTab,busy}){
 const admin=member?.role==='admin',agent=member?.role==='agent';
 const name=member?.displayName||user?.displayName?.split(' ')[0]||(member?.workerId?member.workerId[0].toUpperCase()+member.workerId.slice(1):'');
 $('homeGreeting').textContent=name?'Hi, '+name+'.':'Welcome home.';
 $('accountInitial').textContent=(name||'H').slice(0,1).toUpperCase();$('accountName').textContent=name||'Household';
 const open=state.tasks.filter(t=>!t.completed);
 const toDo=open.filter(t=>t.nonUrgent!==true).length,spare=open.filter(t=>t.nonUrgent===true).length;
 const unread=state.messages.filter(m=>!m.read).length;
 const attention=$('homeAttention');attention.replaceChildren();
 // Start-of-shift brief: what the house manager needs to read and do, on one screen.
 const brief=$('shiftBrief');brief.replaceChildren();
 const notes=state.messages.filter(m=>!m.read).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
 if(loaded.has('messages')&&notes.length){
  const sec=node('section',null,'brief-section brief-notes');sec.append(node('h3',admin?(notes.length===1?'1 unread note':notes.length+' unread notes'):(notes.length===1?'1 note for you':notes.length+' notes for you'),'brief-title'));
  for(const m of notes.slice(0,4)){const card=node('article',null,'brief-note');card.append(icon('notes'),node('p',m.text,'brief-note-text'));const got=node('button','Got it','btn-small brief-ack');got.type='button';got.disabled=!!busy?.has('msg:'+m.id);got.setAttribute('aria-label','Mark note as read: '+m.text.slice(0,60));got.onclick=()=>action('msg:'+m.id,()=>backend.update('messages',m.id,{read:true}));card.append(got);sec.append(card);}
  if(notes.length>4){const more=node('button','See all '+notes.length+' notes','text-link brief-more');more.type='button';more.onclick=()=>switchTab('messages');sec.append(more);}
  brief.append(sec);
 }
 if(loaded.has('tasks')){
  const jobs=open.filter(t=>t.nonUrgent!==true);
  const sec=node('section',null,'brief-section brief-jobs');sec.append(node('h3',jobs.length?(jobs.length===1?'1 extra job today':jobs.length+' extra jobs today'):'No extra jobs today','brief-title'));
  for(const t of jobs.slice(0,6)){const row=node('div',null,'brief-job');const tick=node('button',null,'checkbox');tick.type='button';tick.setAttribute('role','checkbox');tick.setAttribute('aria-checked','false');tick.setAttribute('aria-label','Done: '+t.description);tick.append(icon('check'));tick.disabled=!!busy?.has('task:'+t.id);tick.onclick=()=>action('task:'+t.id,()=>backend.update('tasks',t.id,{completed:true,completedAt:backend.timestamp()}));row.append(tick,node('span',t.description,'brief-job-text'));sec.append(row);}
  if(jobs.length>6){const more=node('button','See all '+jobs.length+' jobs','text-link brief-more');more.type='button';more.onclick=()=>switchTab('tasks');sec.append(more);}
  brief.append(sec);
 }
 $('homeSpareTasks').hidden=!loaded.has('tasks')||!spare;
 $('homeSpareTasks').replaceChildren(icon('leaf'),node('span',spare+' '+(spare===1?'task':'tasks')+' for spare time'),icon('arrow'));
 $('homeSpareTasks').onclick=()=>{switchTab('tasks');$('tasks-spare-time')?.scrollIntoView({block:'start'});};
 const shop=$('homeShopLink'),items=state.shopping.length;shop.hidden=!loaded.has('shopping')||!items;shop.replaceChildren(icon('shop'),node('span',items+(items===1?' thing':' things')+' on the shopping list'),icon('arrow'));
 const readyHome=loaded.has('tasks')&&loaded.has('messages');
 $('homeSummary').textContent=readyHome?'':'Checking updates…';$('homeSummary').hidden=readyHome;
 const pay=$('homePay');pay.replaceChildren();
 const payReady=['timeEntries','expenses','payments'].every(k=>loaded.has(k))&&!invalid;
 if(!agent&&payReady){
  const people=admin?state.workers.filter(w=>['amy','ella'].includes(w.id)):[{id:member?.workerId,displayName:name}];
  for(const w of people){const p=payPosition(state,w.id),words=payWords(p,w.displayName||w.id,!admin);
   const b=node('button',null,'pay-strip '+words.kind);b.type='button';b.onclick=()=>switchTab('payments');
   const copy=node('span',null,'pay-strip-copy');copy.append(node('span',admin?(w.displayName||w.id)+' · '+words.short:words.label,'pay-strip-label'),node('strong',words.amount,'pay-strip-amount'));
   b.append(icon('pay'),copy,icon('arrow'));if(words.kind!=='credit')b.append(node('span',words.explain,'pay-strip-note'));pay.append(b);}
 }
 $('endShiftHeading').hidden=admin||agent;
 function badge(tab,count,label){const n=$('navBadge-'+tab);n.hidden=!count;n.textContent=count>99?'99+':String(count);n.closest('button').setAttribute('aria-label',label+(count?', '+count+' '+(tab==='messages'?'unread':tab==='tasks'?'to do':'items'):''));}
 const extraCount=$('routineExtraCount');extraCount.hidden=!toDo;extraCount.textContent=toDo;
 badge('messages',unread,'Notes');badge('shopping',state.shopping.length,'Shop');
 const primary=admin||agent?'Add task':'Log hours',secondary=admin?'Record payment':agent?'Shopping':'Add expense';
 $('homePrimary').replaceChildren(icon(admin||agent?'plus':'clock'),node('span',primary));$('homePrimary').onclick=()=>{if(admin||agent){switchTab('tasks');$('newTaskInput').focus();}else $('sheet-addTimeForm').showModal();};
 $('homeSecondary').replaceChildren(icon(admin?'pay':agent?'shop':'plus'),node('span',secondary));$('homeSecondary').onclick=()=>agent?switchTab('shopping'):$(admin?'sheet-addPaymentForm':'sheet-addExpenseForm').showModal();
 $('homePrimary').disabled=!admin&&!agent&&financialBusy;$('homeSecondary').disabled=!agent&&financialBusy;
 $('recordPaymentShortcut').hidden=!admin;
 document.querySelector('.nav-btn[data-tab="payments"]').hidden=agent;
 $('homePayLink').hidden=agent;$('workerSelectLabel').hidden=!admin;
 const combined=$('combinedActivity');combined.replaceChildren();const rows=[];
 for(const [id,label] of [['timeEntryList','Hours'],['expenseList','Expense']])for(const child of Array.from($(id).children)){
  if(!child.classList.contains('entry-item'))continue;
  const date=child.dataset.date||'';child.prepend(node('p',label,'activity-type'));rows.push({date,child});
 }
 rows.sort((a,b)=>b.date.localeCompare(a.date));combined.append(...rows.map(x=>x.child));
 if(!rows.length)combined.append(node('p',ready?'No entries for this person.':'Checking current history…','empty-state'));
 const paymentCount=state.payments.filter(e=>e.workerId===workerId&&!e.voided).length;
 $('paymentHistorySummary').textContent=loaded.has('payments')?`${paymentCount} ${paymentCount===1?'payment':'payments'} recorded`:'Checking payment history…';
 const card=document.querySelector('.balance-card');card.classList.remove('credit','low','owed','square');
 if(!agent&&ready&&!invalid){const w=state.workers.find(x=>x.id===workerId),p=payPosition(state,workerId),words=payWords(p,w?.displayName||workerId,!admin);
  card.classList.add(words.kind);card.querySelector('.balance-label').textContent=words.label;$('balanceAmount').textContent=words.amount;$('balanceExplain').textContent=words.explain;}
 else{card.querySelector('.balance-label').textContent='Pay position';$('balanceExplain').textContent='';}
 // Field disabling remains owned by the tested financial controller.
 document.querySelectorAll('[data-sheet]').forEach(b=>b.disabled=financialBusy||agent);
 document.querySelectorAll('.sheet-person').forEach(n=>n.textContent=state.workers.find(w=>w.id===workerId)?.displayName||workerId);
}
