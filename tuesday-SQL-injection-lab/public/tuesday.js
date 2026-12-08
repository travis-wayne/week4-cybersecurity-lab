function assertLocalLesson() {
  if (window.location.protocol !== 'http:' || window.location.hostname !== '127.0.0.1') {
    throw new Error('Open this lesson at http://127.0.0.1:<port> before using the exercise.');
  }
}

async function searchLocalCatalog(searchTerm) {
  assertLocalLesson();
  if (typeof searchTerm !== 'string') {
    throw new TypeError('Pass one search term as a string.');
  }

  const endpoint = new URL('/api/tuesday/search', window.location.origin);
  endpoint.searchParams.set('q', searchTerm);
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The local search could not be completed.');
  return data;
}

window.runLocalSearch = async function (searchTerm) {
  const data = await searchLocalCatalog(searchTerm);
  console.info(
    `Local search: ${data.resultCount} rows; ` +
    `${data.customerRecordsReturned} synthetic customer records; ` +
    `${data.caseRecordsReturned} challenge case records.`
  );
  console.table(data.rows);
  return data;
};

window.submitLocalFlag = async function (flag) {
  assertLocalLesson();
  if (typeof flag !== 'string') {
    throw new TypeError('Pass the flag as a string.');
  }

  const response = await fetch('/api/tuesday/verify-flag', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ flag }),
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The local flag could not be checked.');

  console.info(data.correct ? 'Flag accepted for this local instance.' : 'Flag not accepted.');
  return data;
};

function renderSearchResults(container, rows) {
  container.replaceChildren();
  if (rows.length === 0) {
    container.textContent = 'No matching records.';
    return;
  }

  const columns = [
    ['ID', ['id']],
    ['Record type', ['recordType']],
    ['Name / title', ['name', 'title']],
    ['Category / reference', ['category', 'reference']],
    ['Description / note', ['description', 'note']],
    ['Email', ['email']],
    ['City', ['city']],
    ['Flag', ['flag']],
  ];
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const [label] of columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    head.append(cell);
  }

  const body = table.createTBody();
  for (const row of rows) {
    const tableRow = body.insertRow();
    for (const [, keys] of columns) {
      const cell = tableRow.insertCell();
      const value = keys.map((key) => row[key]).find((item) => item !== null && item !== undefined);
      cell.textContent = value === null || value === undefined ? '' : String(value);
    }
  }
  container.append(table);
}

const pageSearchForm = document.querySelector('#page-search-form');
if (pageSearchForm) {
  const searchInput = pageSearchForm.querySelector('#page-search-term');
  const status = document.querySelector('#page-search-status');
  const resultContainer = document.querySelector('#page-search-results');

  pageSearchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    status.textContent = 'Searching the local catalog...';
    resultContainer.replaceChildren();

    try {
      const data = await searchLocalCatalog(searchInput.value);
      status.textContent =
        `${data.resultCount} rows; ${data.customerRecordsReturned} synthetic customer records; ` +
        `${data.caseRecordsReturned} challenge case records.`;
      renderSearchResults(resultContainer, data.rows);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'The local search failed.';
    }
  });
}
