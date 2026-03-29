const supabase = require("../Config/supabase");

const authenticateSession = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) return res.status(401).json({ error: "No token provided" });

  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);
    if (error || !user) return res.status(403).json({ error: "Invalid token" });

    // --- FETCH ROLE FROM PROFILE ---
    const { data: profile } = await supabase
      .from('users_profile')
      .select('role')
      .eq('id', user.id)
      .single();

    req.user = { ...user, role: profile?.role || 'User' };
    next();
  } catch (err) {
    res.status(500).json({ error: "Auth Verification Failed" });
  }
};

module.exports = authenticateSession;
