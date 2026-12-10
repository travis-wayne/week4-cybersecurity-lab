function setStatus(element, message, kind = '') {
  element.textContent = message;
  element.className = `status${kind ? ` ${kind}` : ''}`;
}

async function requestJson(url, options = {}) {
  if (window.location.protocol !== 'http:' || window.location.hostname !== '127.0.0.1') {
    throw new Error('Open this lesson at its local 127.0.0.1 address.');
  }
  const response = await fetch(url, { cache: 'no-store', ...options });
  const data = await response.json();
  return { response, data };
}

async function postSso(payload) {
  return requestJson('/api/monday-defense/sso/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function runRetests() {
  const button = document.querySelector('#run-retest');
  const status = document.querySelector('#retest-status');
  const resultsContainer = document.querySelector('#retest-results');
  button.disabled = true;
  resultsContainer.replaceChildren();
  setStatus(status, 'Running four controls against the Monday defense target…');

  const outcomes = [];
  async function check(name, action) {
    try {
      outcomes.push({ name, passed: await action() });
    } catch (error) {
      outcomes.push({
        name,
        passed: false,
        detail: error instanceof Error ? error.message : 'Unexpected request failure.',
      });
    }
  }

  try {
    const { response: assertionResponse, data: assertionData } = await requestJson(
      '/api/monday-defense/demo/learner-assertion'
    );
    if (!assertionResponse.ok || !assertionData.assertion || !assertionData.email) {
      throw new Error('Could not obtain the fixed local learner assertion.');
    }

    await check('Valid learner assertion keeps the learner role', async () => {
      const { response, data } = await postSso({
        email: assertionData.email,
        assertion: assertionData.assertion,
      });
      if (!response.ok || data.role !== 'user' || typeof data.token !== 'string') return false;
      const caseResponse = await requestJson('/api/monday-defense/admin/case', {
        headers: { Authorization: `Bearer ${data.token}` },
      });
      return caseResponse.response.status === 403;
    });

    await check('Client-supplied admin role is rejected', async () => {
      const { response, data } = await postSso({
        email: assertionData.email,
        assertion: assertionData.assertion,
        isAdmin: true,
      });
      return response.status === 400 && !data.token;
    });

    await check('Assertion and submitted identity must match', async () => {
      const { response, data } = await postSso({
        email: 'admin@meridian.local',
        assertion: assertionData.assertion,
      });
      return response.status === 401 && !data.token;
    });

    await check('A modified assertion is rejected', async () => {
      const { response, data } = await postSso({
        email: assertionData.email,
        assertion: `${assertionData.assertion}invalid`,
      });
      return response.status === 401 && !data.token;
    });
  } catch (error) {
    setStatus(
      status,
      error instanceof Error ? error.message : 'Could not run the Monday checks.',
      'error'
    );
  }

  const list = document.createElement('ul');
  for (const outcome of outcomes) {
    const item = document.createElement('li');
    item.className = `result-item${outcome.passed ? '' : ' fail'}`;
    item.textContent = `${outcome.passed ? 'PASS' : 'FAIL'} — ${outcome.name}${outcome.detail ? ` (${outcome.detail})` : ''}`;
    list.append(item);
  }
  resultsContainer.append(list);

  if (outcomes.length === 4) {
    try {
      const { response, data } = await requestJson('/api/monday-defense/status');
      const allPassed = outcomes.every((outcome) => outcome.passed);
      if (allPassed && response.ok && data.patchStatus === 'patched') {
        setStatus(status, 'Re-test passed: roles come from verified identity and altered assertions are rejected.', 'success');
      } else if (allPassed && data.patchStatus !== 'patched') {
        setStatus(status, 'Behavior checks passed, but set PATCH_STATUS to patched after reviewing the code.', 'warning');
      } else {
        setStatus(status, 'Re-test not passed. Review each control, patch the defense target, restart, and try again.', 'error');
      }
    } catch (error) {
      setStatus(status, error instanceof Error ? error.message : 'Could not confirm target status.', 'error');
    }
  } else if (outcomes.length) {
    setStatus(status, 'Some checks could not run. Review the error above and retry.', 'error');
  }

  button.disabled = false;
}

document.querySelector('#run-retest').addEventListener('click', runRetests);

requestJson('/api/monday-defense/status')
  .then(({ response, data }) => {
    if (!response.ok) throw new Error('Could not read the target status.');
    document.querySelector('#patch-status').textContent = data.patchStatus;
  })
  .catch((error) => {
    document.querySelector('#patch-status').textContent =
      error instanceof Error ? error.message : 'Unavailable';
  });
