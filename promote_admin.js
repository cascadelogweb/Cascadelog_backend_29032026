const supabase = require("./Config/supabase");

async function promoteAdmin() {
  console.log('--- DB ADMIN PROMOTION: cascadelog.web@gmail.com ---');
  try {
    const { data, error } = await supabase
      .from('users_profile')
      .update({ role: 'Admin' })
      .eq('email', 'cascadelog.web@gmail.com')
      .select();

    if (error) {
      console.error('ERROR UPDATING ROLE:', error.message);
      return;
    }

    if (data && data.length > 0) {
        console.log('SUCCESS: cascadelog.web@gmail.com is now an ADMIN.');
        console.log(data[0]);
    } else {
        console.log('EMAIL NOT FOUND in users_profile.');
    }

  } catch (e) {
    console.error('CATCH ERROR:', e.message);
  }
}

promoteAdmin();
