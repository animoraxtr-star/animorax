import mongoose, { Schema } from 'mongoose';

const LanguageTrackSchema = new Schema(
  {
    language: {
      type: String,
      required: true,
      trim: true,
    },
    file: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    _id: false,
  },
);

const EpisodeCommentSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      trim: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
  },
  {
    _id: true,
    timestamps: { createdAt: true, updatedAt: false },
  },
);

const EpisodeSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    videoFile: {
      type: String,
      required: true,
      trim: true,
    },
    subtitleTracks: {
      type: [LanguageTrackSchema],
      default: [],
    },
    dubTracks: {
      type: [LanguageTrackSchema],
      default: [],
    },
    comments: {
      type: [EpisodeCommentSchema],
      default: [],
    },
  },
  {
    _id: true,
    timestamps: { createdAt: true, updatedAt: false },
  },
);

const SeasonRatingSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      trim: true,
    },
    username: {
      type: String,
      default: '',
      trim: true,
    },
    value: {
      type: Number,
      required: true,
      min: 1,
      max: 10,
    },
  },
  {
    _id: false,
    timestamps: { createdAt: true, updatedAt: true },
  },
);

const SeasonSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    order: {
      type: Number,
      default: 1,
      min: 1,
    },
    episodes: {
      type: [EpisodeSchema],
      default: [],
    },
    ratings: {
      type: [SeasonRatingSchema],
      default: [],
    },
  },
  {
    _id: true,
    timestamps: { createdAt: true, updatedAt: false },
  },
);

const AnimeSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    coverImage: {
      type: String,
      required: true,
      trim: true,
    },
    bannerImage: {
      type: String,
      required: true,
      trim: true,
    },
    // Legacy alan: eski kayitlarla uyumluluk icin tutuluyor.
    videoUrl: {
      type: String,
      default: '',
      trim: true,
    },
    genres: {
      type: [String],
      default: [],
    },
    categories: {
      type: [String],
      default: [],
    },
    isDubbed: {
      type: Boolean,
      default: false,
    },
    subtitles: {
      type: [String],
      default: [],
    },
    // Legacy alan: eski tek-sezon kayitlari buradaydi.
    episodes: {
      type: [EpisodeSchema],
      default: [],
    },
    seasons: {
      type: [SeasonSchema],
      default: [],
    },
    views: {
      type: Number,
      default: 0,
    },
    // Anime genel puani sezon puanlarindan hesaplanip burada tutulur.
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    type: {
      type: String,
      enum: ['movie', 'series'],
      default: 'series',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export default mongoose.models.Anime || mongoose.model('Anime', AnimeSchema);
