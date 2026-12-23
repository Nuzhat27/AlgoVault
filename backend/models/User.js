const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
    // Profile
    headline: { type: String, default: '', trim: true, maxlength: 120 },
    bio: { type: String, default: '', trim: true, maxlength: 500 },
    college: { type: String, default: '', trim: true, maxlength: 120 },
    targetRole: { type: String, default: '', trim: true, maxlength: 80 },
    targetCompanies: { type: [{ type: String, trim: true, maxlength: 40 }], default: [] },
    githubUrl: { type: String, default: '', trim: true, maxlength: 200 },
    leetcodeUrl: { type: String, default: '', trim: true, maxlength: 200 },
    linkedinUrl: { type: String, default: '', trim: true, maxlength: 200 },
    dailyGoal: { type: Number, default: 2, min: 1, max: 20 },
    interviewDate: { type: Date, default: null },
  },
  { timestamps: true }
);

UserSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

UserSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

UserSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    theme: this.theme,
    headline: this.headline || '',
    bio: this.bio || '',
    college: this.college || '',
    targetRole: this.targetRole || '',
    targetCompanies: this.targetCompanies || [],
    githubUrl: this.githubUrl || '',
    leetcodeUrl: this.leetcodeUrl || '',
    linkedinUrl: this.linkedinUrl || '',
    dailyGoal: this.dailyGoal || 2,
    interviewDate: this.interviewDate || null,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', UserSchema);
