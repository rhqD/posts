// Only relay-generated notices are localized. Player messages are untrusted.
export function relayMessage(input,notices){
  const step=/^第 (\d+) 步出现不同结果，对局已停止。请所有人刷新后重新建房$/.exec(input)
  if(step)return 'Desync at step '+step[1]+'. Match stopped. Everyone refresh and create a new room.'
  return Object.hasOwn(notices,input)?notices[input]:input
}
