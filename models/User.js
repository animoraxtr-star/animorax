import mongoose, { Schema } from 'mongoose';

const WatchedAnimeSchema = new Schema(
  {
    animeId: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    coverImage: {
      type: String,
      default: '',
      trim: true,
    },
    seasonId: {
      type: String,
      default: '',
      trim: true,
    },
    seasonTitle: {
      type: String,
      default: '',
      trim: true,
    },
    episodeId: {
      type: String,
      default: '',
      trim: true,
    },
    episodeTitle: {
      type: String,
      default: '',
      trim: true,
    },
    lastWatchedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const UserSchema = new Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 30,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: function isPasswordRequired() {
        return !this.googleId;
      },
    },
    googleId: {
      type: String,
      default: undefined,
      trim: true,
      unique: true,
      sparse: true,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      default: '',
      trim: true,
    },
    emailVerificationExpiresAt: {
      type: Date,
      default: null,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    bio: {
      type: String,
      default: '',
      maxlength: 240,
      trim: true,
    },
    favoriteGenre: {
      type: String,
      default: '',
      trim: true,
    },
    isWatchedPublic: {
      type: Boolean,
      default: true,
    },
    preferredLanguage: {
      type: String,
      enum: ['tr', 'en'],
      default: 'tr',
    },
    watchedAnime: {
      type: [WatchedAnimeSchema],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export default mongoose.models.User || mongoose.model('User', UserSchema);
