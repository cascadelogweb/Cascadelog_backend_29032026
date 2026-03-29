const fs = require('fs');
const supabase = require("./Config/supabase");

async function debugUsers() {
  try {
    const { data: profiles, error } = await supabase
      .from('users_profile')
      .select('id, email, role, full_name, status')
      .order('created_at', { ascending: false });

    if (error) {
      fs.writeFileSync('users_debug.json', JSON.stringify({ error: error.message }));
      return;
    }

    fs.writeFileSync('users_debug.json', JSON.stringify(profiles, null, 2));

  } catch (e) {
    fs.writeFileSync('users_debug.json', JSON.stringify({ error: e.message }));
  }
}

debugUsers();
