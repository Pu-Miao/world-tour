'use strict'

const AccountPanel=(()=>{
 const profile=document.querySelector('#accountProfile')
 let user=null,dialog,pending=false
 function fields(register){
  return '<label>账户<input name="account" autocomplete="username" required minlength="2" maxlength="32" placeholder="输入登录账户"></label>'+
   '<label>密码<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="'+(register?'new-password':'current-password')+'" placeholder="至少 8 位"></label>'+
   (register?'<label>昵称<input name="nickname" autocomplete="nickname" required minlength="1" maxlength="12" placeholder="自定义游戏内昵称"></label>':'')
 }
 function setUser(next){
  if(dialog?.open&&(!next||next.id!==user?.id))dialog.close()
  user=next||null
  if(!profile)return
  profile.hidden=!user
  if(!user)return
  const label=profile.querySelector('[data-account-display]')
  if(label)label.textContent=user.name
  const icon=profile.querySelector('.accountAvatar')
  if(icon){
   if(typeof avatar==='function'){
    if(!icon.querySelector('svg'))icon.innerHTML=avatar(0)
   }else icon.textContent=Array.from(user.name)[0]
  }
 }
 function message(text,ok=false){
  const status=dialog.querySelector('.accountStatus')
  status.textContent=text
  status.classList.toggle('success',ok)
 }
 async function change(op,fields,form){
  if(pending||!user)return
  pending=true
  const submit=form.querySelector('button[type=submit]')
  submit.disabled=true
  message('正在保存…')
  try{
   const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...fields}),signal:AbortSignal.timeout(10000)})
   const result=await response.json()
   if(result.error){message(result.error);return}
   if(!result.ok)throw Error('请求失败')
   setUser(result.user)
   if(op==='changePassword')form.reset()
   else form.elements.nickname.value=result.user.name
   message(op==='changePassword'?'密码修改成功，其他登录设备已退出。':'昵称已更新',true)
  }catch{message('保存失败，请检查网络后重试')}
  finally{pending=false;submit.disabled=false}
 }
 function createDialog(){
  dialog=document.createElement('dialog')
  dialog.id='accountDialog'
  dialog.setAttribute('aria-labelledby','accountTitle')
  dialog.innerHTML='<div class="accountHeading"><h2 id="accountTitle">账户管理</h2><button type="button" id="accountClose" aria-label="关闭">关闭</button></div>'+
   '<div class="accountIdentity"><span>登录账户</span><strong id="accountValue"></strong></div>'+
   '<form id="nicknameForm"><label>游戏昵称<input name="nickname" autocomplete="nickname" required maxlength="12" minlength="1"></label><button type="submit">保存昵称</button></form>'+
   '<form id="passwordForm"><h3>修改密码</h3>'+
   '<label>原密码<input name="oldPassword" type="password" autocomplete="current-password" required minlength="8" maxlength="128"></label>'+
   '<label>新密码<input name="newPassword" type="password" autocomplete="new-password" required minlength="8" maxlength="128" placeholder="至少 8 位"></label>'+
   '<label>确认新密码<input name="confirmPassword" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label>'+
   '<button class="primary" type="submit">修改密码</button></form><p class="accountStatus" role="status" aria-live="polite"></p>'
  document.body.append(dialog)
  dialog.querySelector('#accountClose').onclick=()=>{if(!pending)dialog.close()}
  dialog.addEventListener('cancel',e=>{if(pending)e.preventDefault()})
  dialog.addEventListener('keydown',e=>e.stopPropagation())
  dialog.querySelector('#nicknameForm').onsubmit=e=>{
   e.preventDefault()
   const form=e.currentTarget
   change('changeNickname',{nickname:form.elements.nickname.value},form)
  }
  dialog.querySelector('#passwordForm').onsubmit=e=>{
   e.preventDefault()
   const form=e.currentTarget,{oldPassword,newPassword,confirmPassword}=form.elements
   if(newPassword.value!==confirmPassword.value){message('两次输入的新密码不一致');return}
   change('changePassword',{oldPassword:oldPassword.value,newPassword:newPassword.value},form)
  }
 }
 if(profile)profile.addEventListener('click',()=>{
  if(!user||pending)return
  if(!dialog)createDialog()
  dialog.querySelector('#accountValue').textContent=user.account||user.name
  dialog.querySelector('#nicknameForm').elements.nickname.value=user.name
  dialog.querySelector('#passwordForm').reset()
  message('')
  if(!dialog.open)dialog.showModal()
 })
 return {setUser,fields}
})()
