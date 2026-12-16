import './news.css';

const form = document.querySelector('form')!;
const email = document.querySelector('input')!;
const submit = document.querySelector('button')!;
const result = document.getElementById('result')!;
const channel = document.querySelector<HTMLAnchorElement>('#channel')!;
const remove = location.hash.startsWith('#unsubscribe=');
const token = location.hash.slice('#unsubscribe='.length);

if (remove) {
  document.querySelector('h1')!.textContent = 'Unsubscribe';
  document.getElementById('summary')!.textContent =
    'Stop receiving Voidmark news? Your pilot and 60 Dev Minutes subscription will not change.';
  document.querySelector('label')!.hidden = true;
  document.querySelector('small')!.hidden = true;
  email.disabled = true;
  email.hidden = true;
  submit.textContent = 'Unsubscribe';
}

fetch('/api/health', { cache: 'no-store' })
  .then((response) => response.json())
  .then(({ subscriberUrl }) => {
    if (subscriberUrl) {
      channel.href = subscriberUrl;
      channel.hidden = false;
    }
  })
  .catch(() => {}); // The form reports network failures on submission.

form.onsubmit = async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  result.className = '';
  result.textContent = 'Sending...';
  try {
    const response = await fetch('/api/news/' + (remove ? 'unsubscribe' : 'subscribe'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(remove ? { token } : { email: email.value, consent: true }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok || !(await response.json()).ok) {
      result.className = 'error';
      result.textContent =
        response.status === 429
          ? 'Too many requests. Try again in a minute.'
          : response.status === 400
            ? remove
              ? 'This unsubscribe link is invalid.'
              : 'Check your email address and try again.'
            : 'Project news is unavailable. Please try again later.';
      return;
    }
    form.reset();
    form.hidden = true;
    result.textContent = remove
      ? 'You are unsubscribed from Voidmark news.'
      : "You're on the list for Voidmark news.";
    if (remove) history.replaceState(null, '', location.pathname);
  } catch {
    result.className = 'error';
    result.textContent = 'Could not reach the server. Check your connection and try again.';
  } finally {
    submit.disabled = false;
  }
};
