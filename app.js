(() => {
"use strict";
const CONFIG = Object.freeze({
  gasUrl: "https://script.google.com/macros/s/AKfycbymiOdxHkJXjPS1E_q1I8FdQqPGlef3NAdb_X-n-H6usC3WhktO_jiXE4td1-NyFvum/exec",
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ],
  version: "0.3.0"
});
const $ = id => document.getElementById(id);
const ui = {
  badge:$("connectionBadge"), room:$("roomInput"), join:$("joinButton"), leave:$("leaveRoomButton"),
  roomStatus:$("roomStatus"), peerStatus:$("peerStatus"), audio:$("audioCallButton"), video:$("videoCallButton"),
  mute:$("muteButton"), camera:$("cameraButton"), hangup:$("hangupButton"),
  local:$("localVideo"), remote:$("remoteVideo"), localPlaceholder:$("localPlaceholder"),
  remotePlaceholder:$("remotePlaceholder"), callStatus:$("callStatus"), timer:$("callTimer"),
  ice:$("iceState"), candidateType:$("candidateType"), pair:$("candidatePair"), rtt:$("rttValue"),
  overlay:$("incomingOverlay"), incomingDescription:$("incomingDescription"),
  accept:$("acceptIncomingButton"), reject:$("rejectIncomingButton"), toast:$("toast"), version:$("appVersion")
};
const state = {
  clientId:makeClientId(), ably:null, channel:null, room:"", joined:false, peerId:null, availablePeerId:null,
  pc:null, localStream:null, remoteStream:null, callId:null, mode:null, pendingOffer:null,
  pendingIce:[], earlyIce:new Map(), ringTimer:null, callStarted:0, clock:null, stats:null,
  ending:false, muted:false, cameraOff:false
};
function makeClientId(){
  try {
    const key="call_client_id_v2";
    let id=sessionStorage.getItem(key);
    if(!id){ id=(crypto.randomUUID ? crypto.randomUUID() : "u-"+Date.now()+"-"+Math.random().toString(36).slice(2)); sessionStorage.setItem(key,id); }
    return id;
  } catch (_) { return "u-"+Date.now()+"-"+Math.random().toString(36).slice(2); }
}
function notify(message){
  ui.toast.textContent=message; ui.toast.classList.add("show");
  clearTimeout(notify.timer); notify.timer=setTimeout(()=>ui.toast.classList.remove("show"),3500);
}
function badge(text,online=false){ui.badge.textContent=text;ui.badge.classList.toggle("online",online);}
function validRoom(v){return /^[A-Za-z0-9_-]{12,40}$/.test(v);}
function tokenRequest(room,done){
  let endpoint;
  try {
    endpoint=new URL(CONFIG.gasUrl);
    if(endpoint.protocol!=="https:" || endpoint.hostname!=="script.google.com" || !/\/macros\/s\/[^/]+\/exec$/.test(endpoint.pathname)) throw new Error("GASの /exec URLを設定してください。");
  } catch(e){done(e,null);return;}
  const cb="__callAuth_"+Date.now()+"_"+Math.random().toString(36).slice(2);
  const script=document.createElement("script");
  let settled=false;
  const finish=(err,data)=>{
    if(settled)return; settled=true; clearTimeout(timer); delete window[cb]; script.remove(); done(err,data);
  };
  window[cb]=(err,data)=>finish(err ? new Error(err.message||"GAS token error") : null,data||null);
  endpoint.searchParams.set("action","ably-token");
  endpoint.searchParams.set("room",room);
  endpoint.searchParams.set("clientId",state.clientId);
  endpoint.searchParams.set("callback",cb);
  script.onerror=()=>finish(new Error("GASに接続できません。URLと公開設定を確認してください。"),null);
  const timer=setTimeout(()=>finish(new Error("GAS認証がタイムアウトしました。"),null),12000);
  script.src=endpoint.toString();
  document.head.appendChild(script);
}
async function joinRoom(){
  if(state.joined || ui.join.disabled)return;
  const room=ui.room.value.trim();
  if(!validRoom(room)){notify("ルームIDは半角英数字・_・-の12〜40文字です。");ui.room.focus();return;}
  if(!window.AblyPubSub?.createClient){notify("Ably Pub/Sub v3 SDKを読み込めません。通信を確認してください。");return;}
  if(!window.isSecureContext){notify("HTTPSで開いてください。");return;}
  ui.join.disabled=true;badge("接続中");ui.roomStatus.textContent="Ablyに接続しています…";state.room=room;
  try{
    state.ably=AblyPubSub.createClient({
      clientId:state.clientId,
      authCallback:(_params,callback)=>tokenRequest(room,callback)
    });
    state.ably.connection.on("connected",()=>{badge(state.joined?"ルーム参加中":"接続中",true);refreshPresence();});
    state.ably.connection.on("disconnected",()=>{badge("再接続中");ui.roomStatus.textContent="Ably再接続中…";});
    state.ably.connection.on("failed",()=>{badge("接続失敗");notify("Ably接続に失敗しました。GAS/Ably設定を確認してください。");});
    state.channel=state.ably.channels.get("call:"+room);
    await state.channel.subscribe(onSignal);
    await state.channel.presence.subscribe(["enter","leave","update"],()=>refreshPresence());
    await state.channel.presence.enter({joinedAt:Date.now()});
    state.joined=true;ui.room.disabled=true;ui.join.disabled=true;ui.leave.disabled=false;
    ui.audio.disabled=false;ui.video.disabled=false;badge("ルーム参加中",true);
    ui.roomStatus.textContent="ルームに参加しました。";await refreshPresence();
  }catch(e){
    console.error(e);notify("参加できません: "+friendlyError(e));await cleanupAbly();
    ui.join.disabled=false;badge("未接続");ui.roomStatus.textContent="参加に失敗しました。";
  }
}
async function refreshPresence(){
  if(!state.channel)return;
  try{
    const members=await state.channel.presence.get();
    const peers=members.filter(m=>m.clientId!==state.clientId);
    state.availablePeerId=peers.length===1?peers[0].clientId:null;
    ui.peerStatus.textContent=peers.length===0?"待機中":peers.length===1?"オンライン": "参加者が多すぎます（"+peers.length+"人）";
  }catch(e){console.warn("presence",e);ui.peerStatus.textContent="確認できません";}
}
async function send(name,to,extra={}){
  if(!state.channel)throw new Error("ルームに参加していません。");
  await state.channel.publish(name,{from:state.clientId,to,callId:state.callId,sentAt:Date.now(),...extra});
}
async function onSignal(message){
  const d=message.data||{};
  if(!d || typeof d!=="object" || d.to!==state.clientId || d.from===state.clientId)return;
  if(!message.clientId || message.clientId!==d.from)return;
  if(typeof d.callId!=="string" || d.callId.length<8 || d.callId.length>100)return;
  try{
    switch(message.name){
      case "offer": await receiveOffer(d); break;
      case "answer": await receiveAnswer(d); break;
      case "ice": await receiveIce(d); break;
      case "hangup": if(d.callId===state.callId&&d.from===state.peerId){notify("相手が通話を終了しました。");await endCall(false);} break;
      case "reject": if(d.callId===state.callId&&d.from===state.peerId){notify(d.reason==="busy"?"相手は通話中です。":"相手が通話を拒否しました。");await endCall(false);} break;
    }
  }catch(e){console.error("signal",e);notify("通話処理エラー: "+friendlyError(e));await endCall(false);}
}
function setCallButtons(active){
  ui.audio.disabled=active||!state.joined;ui.video.disabled=active||!state.joined;
  ui.mute.disabled=!active;ui.camera.disabled=!active||state.mode!=="video";ui.hangup.disabled=!active;
}
async function getPeer(){
  const members=await state.channel.presence.get();
  const peers=members.filter(m=>m.clientId!==state.clientId);
  return peers.length===1?peers[0].clientId:null;
}
async function startCall(mode){
  if(!state.joined||state.callId||state.pc)return;
  try{
    const peer=await getPeer();
    if(!peer){notify("同じルームに相手が1人だけ参加している必要があります。");return;}
    state.peerId=peer;state.callId=crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
    const thisCallId=state.callId;
    state.mode=mode;setCallButtons(true);ui.callStatus.textContent="端末を準備しています…";
    await prepareConnection(mode);
    if(state.callId!==thisCallId){await endCall(false);return;}
    const offer=await state.pc.createOffer();
    await state.pc.setLocalDescription(offer);
    const id=state.callId;
    state.ringTimer=setTimeout(()=>{if(state.callId===id){notify("応答がありませんでした。");endCall(true);}},45000);
    ui.callStatus.textContent="呼び出し中…";
    await send("offer",peer,{description:state.pc.localDescription,mode});
  }catch(e){console.error(e);notify("発信できません: "+friendlyError(e));await endCall(false);}
}
async function receiveOffer(d){
  if(!state.joined || state.callId===d.callId)return;
  if(state.callId||state.pc){
    // Simultaneous call: the lexicographically smaller client ID keeps its outgoing call.
    if(state.peerId===d.from && state.clientId>d.from) await endCall(false);
    else {await send("reject",d.from,{callId:d.callId,reason:"busy"});return;}
  }
  if(!d.description||d.description.type!=="offer"||typeof d.from!=="string")return;
  state.callId=d.callId;state.peerId=d.from;state.mode=d.mode==="video"?"video":"audio";
  state.pendingIce=(state.earlyIce.get(d.callId)||[]).filter(x=>x.from===d.from).map(x=>x.candidate);
  state.earlyIce.delete(d.callId);state.pendingOffer=d;
  setCallButtons(true);ui.callStatus.textContent="着信中…";
  ui.incomingDescription.textContent=(state.mode==="video"?"ビデオ":"音声")+"通話の着信です。応答しますか？";
  ui.overlay.classList.remove("hidden");ui.accept.focus();
}
async function acceptCall(){
  const d=state.pendingOffer;if(!d||d.callId!==state.callId)return;
  const thisCallId=state.callId;
  clearTimeout(state.ringTimer);state.ringTimer=null;
  ui.overlay.classList.add("hidden");
  try{
    await prepareConnection(state.mode);
    if(state.callId!==thisCallId||state.pendingOffer!==d){await endCall(false);return;}
    await state.pc.setRemoteDescription(d.description);
    await flushIce();
    const answer=await state.pc.createAnswer();await state.pc.setLocalDescription(answer);
    await send("answer",d.from,{description:state.pc.localDescription});
    state.pendingOffer=null;ui.callStatus.textContent="接続中…";
  }catch(e){notify("応答できません: "+friendlyError(e));await send("reject",d.from,{reason:"media_error"}).catch(()=>{});await endCall(false);}
}
async function rejectCall(){
  const d=state.pendingOffer;ui.overlay.classList.add("hidden");
  if(d)await send("reject",d.from,{reason:"declined"}).catch(()=>{});
  await endCall(false);
}
async function prepareConnection(mode){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error("このブラウザはカメラ・マイクに対応していません。HTTPSで開いてください。");
  const constraints=mode==="video"
    ?{audio:{echoCancellation:true,noiseSuppression:true},video:{facingMode:"user",width:{ideal:640},height:{ideal:480}}}
    :{audio:{echoCancellation:true,noiseSuppression:true},video:false};
  state.localStream=await navigator.mediaDevices.getUserMedia(constraints);
  ui.local.srcObject=state.localStream;
  ui.localPlaceholder.classList.toggle("hidden",mode==="video");
  state.remoteStream=new MediaStream();ui.remote.srcObject=state.remoteStream;
  ui.remotePlaceholder.classList.remove("hidden");ui.remotePlaceholder.textContent=mode==="audio"?"音声通話の接続待ち…":"相手の映像";
  state.pc=new RTCPeerConnection({iceServers:CONFIG.iceServers,iceTransportPolicy:"all",bundlePolicy:"max-bundle"});
  state.localStream.getTracks().forEach(t=>state.pc.addTrack(t,state.localStream));
  state.pc.ontrack=e=>{
    const tracks=e.streams?.[0]?.getTracks()||[e.track];
    tracks.forEach(t=>{if(!state.remoteStream.getTrackById(t.id))state.remoteStream.addTrack(t);});
    if(e.track.kind==="video")ui.remotePlaceholder.classList.add("hidden");
    else if(state.mode==="audio"){ui.remotePlaceholder.textContent="音声通話中";ui.remotePlaceholder.classList.remove("hidden");}
    ui.remote.play().catch(()=>notify("再生できません。画面をタップしてください。"));
  };
  state.pc.onicecandidate=e=>{
    if(e.candidate&&state.peerId)send("ice",state.peerId,{candidate:e.candidate}).catch(err=>console.warn("ICE publish",err));
  };
  state.pc.oniceconnectionstatechange=()=>{
    if(!state.pc)return;const v=state.pc.iceConnectionState;ui.ice.textContent=v;
    if(v==="connected"||v==="completed"){ui.callStatus.textContent="通話中";startClock();startStats();}
    else if(v==="failed"){ui.callStatus.textContent="直接接続に失敗（TURNなし）";notify("このネットワーク間では直接接続できない可能性があります。");}
    else if(v==="disconnected")ui.callStatus.textContent="接続が不安定です。復帰を待っています…";
  };
}
async function receiveAnswer(d){
  if(!state.pc||d.callId!==state.callId||d.from!==state.peerId)return;
  if(!d.description||d.description.type!=="answer")return;
  clearTimeout(state.ringTimer);state.ringTimer=null;
  await state.pc.setRemoteDescription(d.description);await flushIce();
}
async function receiveIce(d){
  if(!d.candidate || typeof d.callId!=="string" || typeof d.from!=="string")return;
  // ICE can arrive before the user accepts an incoming call. Once the offer
  // has established callId/peerId, queue candidates in pendingIce even when
  // the RTCPeerConnection has not been created yet.
  if(d.callId===state.callId){
    if(d.from!==state.peerId)return;
    if(!state.pc || !state.pc.remoteDescription){
      if(state.pendingIce.length<64)state.pendingIce.push(d.candidate);
      return;
    }
    await state.pc.addIceCandidate(d.candidate);
    return;
  }
  // Candidates that arrive before their offer are held briefly by callId.
  const q=state.earlyIce.get(d.callId)||[];
  if(q.length<64)q.push({from:d.from,candidate:d.candidate});
  state.earlyIce.set(d.callId,q);
  while(state.earlyIce.size>4)state.earlyIce.delete(state.earlyIce.keys().next().value);
}
async function flushIce(){
  if(!state.pc?.remoteDescription)return;
  const list=state.pendingIce.splice(0);
  for(const c of list){try{await state.pc.addIceCandidate(c);}catch(e){console.warn("ICE candidate ignored",e);}}
}
async function endCall(notifyPeer=true){
  if(state.ending)return;state.ending=true;
  const peer=state.peerId,id=state.callId;
  if(notifyPeer&&peer&&id&&state.channel)await send("hangup",peer,{callId:id}).catch(()=>{});
  clearTimeout(state.ringTimer);state.ringTimer=null;clearInterval(state.clock);clearInterval(state.stats);
  state.clock=null;state.stats=null;
  if(state.pc){state.pc.ontrack=null;state.pc.onicecandidate=null;state.pc.close();}
  state.localStream?.getTracks().forEach(t=>t.stop());state.remoteStream?.getTracks().forEach(t=>t.stop());
  ui.local.srcObject=null;ui.remote.srcObject=null;
  ui.localPlaceholder.classList.remove("hidden");ui.remotePlaceholder.classList.remove("hidden");ui.remotePlaceholder.textContent="相手の映像 / 音声";
  state.pc=null;state.localStream=null;state.remoteStream=null;state.callId=null;state.mode=null;state.peerId=null;
  state.pendingOffer=null;state.pendingIce=[];state.muted=false;state.cameraOff=false;
  ui.overlay.classList.add("hidden");ui.mute.textContent="🎙️ マイクOFF";ui.camera.textContent="📷 カメラOFF";
  ui.ice.textContent="—";ui.candidateType.textContent="—";ui.pair.textContent="—";ui.rtt.textContent="—";
  ui.timer.textContent="00:00";ui.callStatus.textContent="通話していません";setCallButtons(false);
  state.ending=false;
}
function startClock(){
  if(state.clock)return;state.callStarted=Date.now();
  state.clock=setInterval(()=>{const s=Math.floor((Date.now()-state.callStarted)/1000);ui.timer.textContent=String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");},1000);
}
function startStats(){
  if(state.stats)return;
  state.stats=setInterval(async()=>{
    if(!state.pc)return;
    try{
      const stats=await state.pc.getStats();let pair=null,local=null,remote=null;
      stats.forEach(x=>{if(x.type==="transport"&&x.selectedCandidatePairId)pair=stats.get(x.selectedCandidatePairId);});
      if(!pair)stats.forEach(x=>{if(x.type==="candidate-pair"&&x.state==="succeeded"&&x.nominated)pair=x;});
      if(pair){
        local=stats.get(pair.localCandidateId);remote=stats.get(pair.remoteCandidateId);
        ui.candidateType.textContent=(local?.candidateType||"?")+" → "+(remote?.candidateType||"?");
        ui.pair.textContent=(local?.protocol||"?")+" / "+(local?.address||local?.ip||"?")+" → "+(remote?.address||remote?.ip||"?");
        ui.rtt.textContent=Number.isFinite(pair.currentRoundTripTime)?Math.round(pair.currentRoundTripTime*1000)+" ms":"—";
      }
    }catch(e){console.warn("getStats",e);}
  },2500);
}
function toggleMute(){
  if(!state.localStream)return;state.muted=!state.muted;
  state.localStream.getAudioTracks().forEach(t=>t.enabled=!state.muted);
  ui.mute.textContent=state.muted?"🎙️ マイクON":"🎙️ マイクOFF";
}
function toggleCamera(){
  if(!state.localStream)return;state.cameraOff=!state.cameraOff;
  state.localStream.getVideoTracks().forEach(t=>t.enabled=!state.cameraOff);
  ui.camera.textContent=state.cameraOff?"📷 カメラON":"📷 カメラOFF";
}
async function cleanupAbly(){
  if(state.channel){try{await state.channel.presence.leave();}catch(_){}}
  if(state.ably){try{state.ably.close();}catch(_){}}
  state.channel=null;state.ably=null;state.joined=false;state.peerId=null;state.availablePeerId=null;
}
async function leaveRoom(){
  await endCall(true);await cleanupAbly();state.room="";
  ui.room.disabled=false;ui.join.disabled=false;ui.leave.disabled=true;ui.audio.disabled=true;ui.video.disabled=true;
  ui.roomStatus.textContent="退出しました。";ui.peerStatus.textContent="未確認";badge("未接続");
}
function friendlyError(e){
  if(e?.name==="NotAllowedError"||e?.name==="PermissionDeniedError")return "カメラ・マイクの使用が許可されていません";
  if(e?.name==="NotFoundError")return "カメラまたはマイクが見つかりません";
  if(e?.name==="NotReadableError")return "カメラ・マイクが他のアプリで使用中かもしれません";
  return e?.message||String(e||"不明なエラー");
}
ui.join.addEventListener("click",joinRoom);ui.leave.addEventListener("click",leaveRoom);
ui.audio.addEventListener("click",()=>startCall("audio"));ui.video.addEventListener("click",()=>startCall("video"));
ui.mute.addEventListener("click",toggleMute);ui.camera.addEventListener("click",toggleCamera);
ui.hangup.addEventListener("click",()=>endCall(true));ui.accept.addEventListener("click",acceptCall);ui.reject.addEventListener("click",rejectCall);
ui.remote.addEventListener("click",()=>ui.remote.play().catch(()=>{}));
ui.room.addEventListener("keydown",e=>{if(e.key==="Enter")joinRoom();});
window.addEventListener("beforeunload",()=>{state.localStream?.getTracks().forEach(t=>t.stop());state.ably?.close();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.joined)refreshPresence();});
ui.version.textContent="v"+CONFIG.version;
})();
