const MAX_RESULTS = 20;

function searchCatalogVulnerable(db, searchTerm) {
  // INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY.
  // Never build production SQL by concatenating untrusted input.
  const sql = `
    SELECT id, name, category, description, NULL AS email, NULL AS city, 'product' AS record_type
    FROM products
    WHERE published = 1
      AND (name || ' ' || sku || ' ' || brand || ' ' || category || ' ' || description)
        LIKE '%${searchTerm}%'
    LIMIT ${MAX_RESULTS}
  `;
  const [result] = db.exec(sql);
  if (!result) return [];

  return result.values.slice(0, MAX_RESULTS).map((values) => {
    const [id, name, category, description, email, city, recordType] = values;
    if (recordType === 'case') {
      return {
        id,
        title: name,
        reference: category,
        note: description,
        flag: email,
        recordType,
      };
    }

    return { id, name, category, description, email, city, recordType };
  });
}

module.exports = { searchCatalogVulnerable };
