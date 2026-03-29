const supabase = require("../Config/supabase");
const transporter = require("../Config/nodemailer");

// Temporary in-memory storage for OTPs
const otpStore = new Map();

// --- 1. Send OTP Logic ---
const sendOtp = async (req, res) => {
  const inputEmail = req.body.email?.trim().toLowerCase();

  if (!inputEmail) return res.status(400).json({ error: "Email is required" });

  console.log(`Processing OTP for: "${inputEmail}"`);

  try {
    // Check if user exists using Supabase Admin
    const { data, error } = await supabase.auth.admin.listUsers();

    if (error) {
      console.error("Supabase Error:", error.message);
      return res.status(500).json({ error: "Database connection error" });
    }

    const user = data.users.find((u) => u.email?.toLowerCase() === inputEmail);

    if (!user) return res.status(404).json({ error: "User not found" });

    // Generate & Store OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore.set(inputEmail, { code: otp, expires: Date.now() + 300000 }); // 5 mins

    // Send Email
    await transporter.sendMail({
      from: "cascadelog.web@gmail.com",
      to: inputEmail,
      subject: "CascadeLog Password Reset OTP",
      text: `Your OTP is: ${otp}`,
    });

    res.json({ message: "OTP sent successfully" });
  } catch (err) {
    console.error("OTP Controller Error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// --- 2. Reset Password Logic ---
const resetPassword = async (req, res) => {
  const inputEmail = req.body.email?.trim().toLowerCase();
  const { otp, newPassword } = req.body;

  const storedOtp = otpStore.get(inputEmail);

  if (!storedOtp)
    return res.status(400).json({ error: "Request a new OTP first" });
  if (Date.now() > storedOtp.expires) {
    otpStore.delete(inputEmail);
    return res.status(400).json({ error: "OTP has expired" });
  }
  if (storedOtp.code !== otp) {
    return res.status(400).json({ error: "Invalid OTP" });
  }

  try {
    const { data } = await supabase.auth.admin.listUsers();
    const user = data.users.find((u) => u.email?.toLowerCase() === inputEmail);

    if (!user) return res.status(404).json({ error: "User not found" });

    const { error } = await supabase.auth.admin.updateUserById(user.id, {
      password: newPassword,
    });

    if (error) throw error;

    otpStore.delete(inputEmail);
    res.json({ message: "Password updated successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// --- 3. User Profile Handshake (Basic) ---
const getUserProfile = (req, res) => {
  res.json({
    message: "Session verified",
    user: { id: req.user.id, email: req.user.email },
  });
};

// --- 4. Get Full Profile (Personal Details + Stats + Recent Activity) ---
const getFullProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    // A. Fetch Personal Details from 'users_profile'
    const { data: profile, error: profileError } = await supabase
      .from("users_profile")
      .select("full_name, email, profile_pic, phone, about, cssurl")
      .eq("id", userId)
      .single();

    if (profileError) {
      console.error("Profile Fetch Error:", profileError.message);
      // Fallback if profile doesn't exist yet
      return res.status(404).json({ error: "Profile not found" });
    }

    // B1. Fetch ALL Tasks for Stats (Streak & Graph) - NO LIMIT
    const { data: allTasks, error: statsError } = await supabase
      .from("daily_tasks")
      .select("created_at") // Only need dates for calculation
      .eq("user_id", userId);

    if (statsError) throw statsError;

    // B2. Fetch LAST 3 Tasks for Display List - WITH LIMIT
    const { data: recentTasks, error: recentError } = await supabase
      .from("daily_tasks")
      .select("created_at, description")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(3);

    if (recentError) throw recentError;

    // --- C. Calculate Streak Logic (Using allTasks) ---
    let streak = 0;
    const today = new Date();
    const uniqueDates = new Set(
      allTasks.map((t) => t.created_at.split("T")[0]),
    );

    // Check backwards from today
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];

      if (uniqueDates.has(dateStr)) {
        streak++;
      } else if (i === 0) {
        // If today is missing, check yesterday before breaking
        continue;
      } else {
        break; // Break on first missing day
      }
    }

    // --- D. Calculate Monthly Submissions (Using allTasks) ---
    const currentMonth = today.getMonth();
    const monthlyCount = allTasks.filter(
      (t) => new Date(t.created_at).getMonth() === currentMonth,
    ).length;

    // --- E. Prepare Response ---
    res.json({
      details: {
        name: profile.full_name,
        email: profile.email,
        profileImg: profile.profile_pic, // Send image URL
        phone: profile.phone || "Not Set",
        about: profile.about || "",
        cssurl: profile.cssurl || "",
      },
      stats: {
        streak: streak,
        monthly: monthlyCount,
        total: allTasks.length, // Total count from all tasks
      },
      activity: {
        // Return dates from ALL tasks for the graph
        dates: Array.from(uniqueDates),
        // Return only the top 3 for the recent list
        recent: recentTasks.map((t) => ({
          name: t.battle_name || "Daily Activity",
          date: new Date(t.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          time: new Date(t.created_at).toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          }),
          description: t.description || "",
        })),
      },
    });
  } catch (err) {
    console.error("Full Profile Error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// --- 5. Update Avatar (Upload Image) ---
const updateAvatar = async (req, res) => {
  try {
    const userId = req.user.id;
    const file = req.file; // From Multer

    if (!file) return res.status(400).json({ error: "No image uploaded" });

    // A. Upload to Supabase Storage ('userprofiles' bucket)
    const filePath = `${userId}/avatar_${Date.now()}.png`;

    const { error: uploadError } = await supabase.storage
      .from("userprofiles")
      .upload(filePath, file.buffer, {
        contentType: file.mimetype,
        upsert: true,
      });

    if (uploadError) throw uploadError;

    // B. Get Public URL
    const { data: urlData } = supabase.storage
      .from("userprofiles")
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    // C. Update 'users_profile' Table
    const { error: dbError } = await supabase
      .from("users_profile")
      .update({ profile_pic: publicUrl })
      .eq("id", userId);

    if (dbError) throw dbError;

    res.json({ message: "Avatar updated", url: publicUrl });
  } catch (err) {
    console.error("Avatar Upload Error:", err);
    res.status(500).json({ error: "Failed to update avatar" });
  }
};

// --- 6. Update About Me ---
const updateAbout = async (req, res) => {
  try {
    const userId = req.user.id;
    const { about } = req.body;

    const { error } = await supabase
      .from("users_profile")
      .update({ about: about })
      .eq("id", userId);

    if (error) throw error;

    res.json({ message: "About section updated successfully" });
  } catch (err) {
    console.error("Update About Error:", err);
    res.status(500).json({ error: "Failed to update profile" });
  }
};

// --- 7. Update CSS URL ---
const updateCssUrl = async (req, res) => {
  try {
    const userId = req.user.id;
    const { cssurl } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized: No user ID" });

    console.log(`Update Request - UserID: ${userId}, New CSS URL: "${cssurl}"`);

    // Try updating 'cssurl' first, then 'css_url' if it fails
    let { data, error } = await supabase
      .from("users_profile")
      .update({ cssurl: cssurl || "" })
      .eq("id", userId)
      .select();

    if (error && error.message.includes("column \"cssurl\" does not exist")) {
      console.warn("Column 'cssurl' not found, falling back to 'css_url'");
      const retry = await supabase
        .from("users_profile")
        .update({ css_url: cssurl || "" })
        .eq("id", userId)
        .select();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error("Supabase Database Error:", error.message);
      return res.status(500).json({ error: `DB Error: ${error.message}` });
    }

    if (!data || data.length === 0) {
      console.warn(`Update executed but no row was matched for userId: ${userId}`);
      return res.status(404).json({ error: "Profile row not found for this user." });
    }

    console.log("Database update successful!");
    res.json({ message: "CSS Battle URL updated successfully", data: data[0] });
  } catch (err) {
    console.error("Catch Block - Update CSS URL Failure:", err);
    res.status(500).json({ error: `Internal Server Error: ${err.message}` });
  }
};

module.exports = {
  sendOtp,
  resetPassword,
  getUserProfile,
  getFullProfile,
  updateAvatar,
  updateAbout,
  updateCssUrl,
};
