export function getCairoCountdown(now = new Date(), target = Date.UTC(2026, 11, 31, 22, 0, 0)) {
  const distance = Math.max(0, target - now.getTime());
  return {
    days: Math.floor(distance / 86400000),
    hours: Math.floor((distance / 3600000) % 24),
    minutes: Math.floor((distance / 60000) % 60),
    seconds: Math.floor((distance / 1000) % 60),
  };
}

export function startCountdown(onTick, target = Date.UTC(2026, 11, 31, 22, 0, 0)) {
  const tick = () => onTick(getCairoCountdown(new Date(), target));
  tick();
  return setInterval(tick, 1000);
}
