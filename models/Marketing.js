import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  _id: String,
  businessName: { type: String, default: 'ManeForge Gym', maxlength: 100, required: true },
  seoTitle: { type: String, default: '', maxlength: 100 },
  seoDescription: { type: String, default: '', maxlength: 320 },
  socialShareImage: { type: String, default: '' },
  websiteUrl: { type: String, default: '' },
  publicContactEmail: { type: String, default: '', maxlength: 254, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  publicPhone: { type: String, default: '', match: /^\+?\d{7,15}$/ },
  whatsappNumber: { type: String, default: '', match: /^\+?\d{7,15}$/ },
  socialMediaLinks: { type: [String], default: [] }
}, { timestamps: true })

export default mongoose.model('Marketing', schema)
