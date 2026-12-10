const MAX_RESULTS = 20;

// INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY.
// Students: edit this Thursday-only copy, not the Tuesday baseline.
const PATCH_STATUS = 'vulnerable';

function mapRow(row) {
  const recordType = row.record_type;
  if (recordType === 'case') {
    return {
      id: row.id,
      title: row.name,
      reference: row.category,
      note: row.description,
      flag: row.email,
      recordType,
    };
  }
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    email: row.email,
    city: row.city,
    recordType,
  };
}

function searchCatalog(db, searchTerm) {
  // Replace this interpolation with a prepared statement and bound LIKE parameter.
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
  return result.values.slice(0, MAX_RESULTS).map((values) => mapRow({
    id: values[0],
    name: values[1],
    category: values[2],
    description: values[3],
    email: values[4],
    city: values[5],
    record_type: values[6],
  }));
}



module.exports = { MAX_RESULTS, PATCH_STATUS, searchCatalog };
