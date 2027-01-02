import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import nodemailer from 'nodemailer'
import bcrypt from 'bcryptjs'
import generateToken from '../utils/generateToken.js'

let db, server, base, user, token, mail, mailFailure
const id = () => new mongoose.Types.ObjectId()
const credentials = { email: 'test@example.invalid', password: 'TestOnly!94260' }
const { models } = mongoose

before(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, instanceOpts: [{ launchTimeout: 120000 }] })
  // Exercise the deployed cold-start configuration without a guardian override.
  delete process.env.GUARDIAN_APPROVAL_URL
  Object.assign(process.env, {
    DOTENV_CONFIG_PATH: 'test/absent.env', VERCEL: '1', NODE_ENV: 'test',
    CHATBOT_ENABLED: 'false', CHATBOT_AI_ENABLED: 'false', CHATBOT_MAX_MESSAGE_LENGTH: '500',
    MONGO_URI: db.getUri('fictional'), JWT_SECRET: 'a'.repeat(40), OTP_SECRET: 'b'.repeat(40),
    JWT_EXPIRES_IN: '1h', FRONTEND_URL: 'https://example.invalid',
    EMAIL_USER: 'mail@example.invalid', EMAIL_PASS: 'test',
    CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'test', CLOUDINARY_API_SECRET: 'test'
  })
  assert.match(process.env.MONGO_URI, /^mongodb:\/\/127\.0\.0\.1:/)
  nodemailer.createTransport = () => ({ sendMail: async data => {
    if (mailFailure) throw mailFailure
    mail = data.html
    return {}
  } })
  const { default: app } = await import('../server.js')
  await mongoose.connect(process.env.MONGO_URI)
  await Promise.all(Object.values(models).map(model => model.init()))
  server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  base = 'http://127.0.0.1:' + server.address().port + '/api'
  user = await models.User.create({ ...credentials, name: 'Test Member', isVerified: true,
    password: await bcrypt.hash(credentials.password, 4) })
  token = generateToken(user._id)
})
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  await mongoose.disconnect()
  await db?.stop()
})

async function api(method, path, status, jwt, body) {
  const res = await fetch(base + path, { method, headers: {
    'Content-Type': 'application/json', ...(jwt && { Authorization: 'Bearer ' + jwt })
  }, body: JSON.stringify(body) })
  const data = await res.json()
  assert.equal(res.status, status, path + ' ' + data.message)
  assert.equal(data.success, status < 400)
  return data
}

const splashDefaults = {
  splashEnabled: true,
  splashLogo: '',
  useGymLogo: true,
  splashTagline: 'Train Like a Beast. Rise Like a King.',
  splashBackgroundColor: '#0A0B08',
  splashLoadingColor: '#C6FF00',
  splashDuration: 2
}

function checkBranding(data, expected) {
  for (const [key, value] of Object.entries(expected)) assert.equal(data.settings[key], value, key)
  for (const key of ['splashLogoPublicId', 'jazzCashNumber', 'easyPaisaNumber',
    'bankName', 'bankAccountNumber', 'bankAccountTitle']) {
    assert.equal(Object.hasOwn(data.settings, key), false, key)
  }
}

async function splashUpload(jwt, bytes, mime, fields = {}, field = 'splashLogo') {
  const form = new FormData()
  form.set(field, new Blob([bytes], { type: mime }), 'logo.' + mime.split('/')[1])
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value))
  const response = await fetch(base + '/settings', {
    method: 'PUT', body: form, headers: { Authorization: 'Bearer ' + jwt }
  })
  return { status: response.status, data: await response.json() }
}

async function mockSplashMedia(t) {
  const { default: cloudinary } = await import('../config/cloudinary.js')
  const { Writable } = await import('node:stream')
  const uploads = [], retired = []
  t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
    const publicId = options.folder + '/' + id()
    uploads.push(publicId)
    return new Writable({
      write(chunk, encoding, done) { done() },
      final(done) {
        callback(null, { public_id: publicId, secure_url: 'https://example.invalid/' + id() + '.png' })
        done()
      }
    })
  })
  t.mock.method(cloudinary.uploader, 'destroy', async publicId => {
    retired.push(publicId)
    return { result: 'ok' }
  })
  return { uploads, retired, cloudinary }
}

test('splash defaults work on existing records and splash-only reset preserves gym settings', async () => {
  const admin = await fixtureAccount('splashadmin', 'admin')
  const existing = { key: 'gym-settings', gymName: 'Example Gym', logo: '/brand.png',
    primaryColor: '#123456', bankName: 'Private Bank', tagline: 'Original tagline' }
  await models.Settings.collection.insertOne(existing)
  const defaults = await api('GET', '/settings', 200)
  checkBranding(defaults, { ...splashDefaults, effectiveSplashLogo: existing.logo })
  const values = { splashEnabled: false, splashTagline: 'New tagline', splashDuration: 2.5,
    splashBackgroundColor: '#101010', splashLoadingColor: '#ABC123', useGymLogo: false }
  checkBranding(await api('PUT', '/settings', 200, admin.jwt, values), values)
  checkBranding(await api('GET', '/settings', 200), { ...values, effectiveSplashLogo: '' })
  const reset = await api('POST', '/settings/splash/reset', 200, admin.jwt)
  checkBranding(reset, { ...splashDefaults, gymName: existing.gymName, effectiveSplashLogo: existing.logo })
  const saved = await models.Settings.collection.findOne({ key: existing.key })
  for (const key of ['gymName','logo','tagline','primaryColor','bankName']) {
    assert.equal(saved[key], existing[key])
  }
  assert.equal(await models.Settings.countDocuments(), 1)
})

test('splash writes and reset require admins and reject invalid fields', async () => {
  const admin = await fixtureAccount('splashvalidation', 'admin')
  const member = await fixtureAccount('splashmember')
  for (const [method, path] of [['PUT','/settings'], ['POST','/settings/splash/reset']]) {
    await api(method, path, 401, null, { splashEnabled: false })
    await api(method, path, 403, member.jwt, { splashEnabled: false })
  }
  for (const invalid of [
    { splashLogoPublicId: 'private', gymName: 'Unwanted' }, { splashLogo: 'https://example.invalid/not-uploaded' },
    { splashEnabled: 1 }, { useGymLogo: 'yes' }, { splashTagline: 'x'.repeat(101) },
    { splashTagline: ['invalid'] }, { splashDuration: 0 }, { splashDuration: 5.1 },
    { splashDuration: '3seconds' }, { splashDuration: false }, { splashDuration: null },
    { splashBackgroundColor: '#fff' }, { splashLoadingColor: '#GG0000' }
  ]) await api('PUT', '/settings', 400, admin.jwt, invalid)
  for (const splashDuration of [1,5]) {
    const update = { splashDuration, splashTagline: 'A'.repeat(100) }
    checkBranding(await api('PUT', '/settings', 200, admin.jwt, update), update)
  }
})

test('splash logo checks decoded pixels, MIME, size and shape before any cloud upload', async t => {
  const { uploads } = await mockSplashMedia(t)
  const { default: sharp } = await import('sharp')
  const admin = await fixtureAccount('splashimages', 'admin')
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } }).png().toBuffer()
  for (const [bytes, mime, status] of [
    [png, 'image/jpeg', 415], [png.subarray(0, 24), 'image/png', 415],
    [Buffer.alloc(4 * 1024 * 1024 + 1), 'image/png', 413]
  ]) {
    const result = await splashUpload(admin.jwt, bytes, mime)
    assert.equal(result.status, status, result.data.message)
  }
  assert.equal((await splashUpload(admin.jwt, png, 'image/png', { splashDuration: '8' })).status, 400)
  assert.deepEqual(uploads, [])
})

test('custom splash logo persists privately, switches sources, and cleans up on replacement and reset', async t => {
  const { uploads, retired } = await mockSplashMedia(t)
  const { default: sharp } = await import('sharp')
  const admin = await fixtureAccount('splashbranding', 'admin')
  await api('PUT', '/settings', 200, admin.jwt, { logo: '/gym-logo.png' })
  for (const format of ['jpeg','png','webp']) {
    const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#abcdef' } })
      .toFormat(format).toBuffer()
    const { status, data } = await splashUpload(admin.jwt, image, 'image/'+format,
      { splashEnabled: true, useGymLogo: false, splashDuration: 3.5 })
    assert.equal(status, 200, data.message)
    assert.equal(data.cleanupPending, false)
    const saved = await models.Settings.findOne().select('+splashLogoPublicId')
    assert.equal(saved.splashLogoPublicId, uploads.at(-1))
    assert.equal(saved.toJSON().splashLogoPublicId, undefined)
    assert.equal((await models.Settings.findOne()).splashLogoPublicId, undefined)
    checkBranding(data, { splashLogo: saved.splashLogo, effectiveSplashLogo: saved.splashLogo,
      useGymLogo: false, splashDuration: 3.5, splashEnabled: true })
    assert.equal(JSON.stringify(data).includes(uploads.at(-1)), false)
    checkBranding(await api('GET', '/settings', 200), { effectiveSplashLogo: saved.splashLogo })
    assert.deepEqual(retired, uploads.slice(0, -1))
  }
  const switched = await api('PUT', '/settings', 200, admin.jwt, { useGymLogo: true })
  checkBranding(switched, { effectiveSplashLogo: '/gym-logo.png' })
  assert.ok(switched.settings.splashLogo)
  assert.equal(retired.length, 2)
  checkBranding(await api('POST', '/settings/splash/reset', 200, admin.jwt), splashDefaults)
  assert.deepEqual(retired, uploads)
  assert.equal((await models.Settings.findOne().select('+splashLogoPublicId')).splashLogoPublicId, '')
})

test('splash cleanup protects shared images and reports provider failures after commit', async t => {
  const { retired, cloudinary } = await mockSplashMedia(t)
  const admin = await fixtureAccount('splashretire', 'admin')
  const shared = 'https://example.invalid/shared.png'
  const key = { key: 'gym-settings' }
  await api('PUT', '/settings', 200, admin.jwt, { logo: shared })
  await models.Settings.updateOne(key, { splashLogo: shared, splashLogoPublicId: 'fitgym-pro/settings/splash-logos/shared' })
  await api('POST', '/settings/splash/reset', 200, admin.jwt)
  assert.deepEqual(retired, [])
  await models.Settings.updateOne(key, { splashLogo: 'https://example.invalid/old.png',
    splashLogoPublicId: 'fitgym-pro/settings/splash-logos/old' })
  cloudinary.uploader.destroy.mock.mockImplementation(async () => ({ result: 'failed' }))
  const reset = await api('POST', '/settings/reset', 200, admin.jwt)
  assert.equal(reset.cleanupPending, true)
  checkBranding(await api('GET', '/settings', 200), splashDefaults)
})

test('two concurrent splash replacements keep the winning logo and retire only superseded uploads', async t => {
  const { uploads, retired } = await mockSplashMedia(t)
  const admin = await fixtureAccount('splashconcurrent', 'admin')
  const { default: sharp } = await import('sharp')
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#112233' } })
    .png().toBuffer()
  const upload = () => splashUpload(admin.jwt, bytes, 'image/png', { useGymLogo: false })
  assert.equal((await upload()).status, 200)
  const results = await Promise.all([upload(), upload()])
  assert.deepEqual(results.map(response => response.status), [200, 200])
  const stored = await models.Settings.findOne().select('+splashLogoPublicId')
  assert.ok(uploads.slice(1).includes(stored.splashLogoPublicId))
  assert.deepEqual(retired.sort(), uploads.filter(id => id !== stored.splashLogoPublicId).sort())
  checkBranding(await api('GET', '/settings', 200), { effectiveSplashLogo: stored.splashLogo })
  await api('POST', '/settings/splash/reset', 200, admin.jwt)
})

test('a failed settings validation discards only the new upload and preserves the prior logo', async t => {
  const { uploads, retired } = await mockSplashMedia(t)
  const admin = await fixtureAccount('splashrollback', 'admin')
  const { default: sharp } = await import('sharp')
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#112233' } })
    .png().toBuffer()
  const first = await splashUpload(admin.jwt, png, 'image/png')
  assert.equal(first.status, 200)
  const original = models.Settings.findOneAndUpdate.bind(models.Settings)
  const mock = t.mock.method(models.Settings, 'findOneAndUpdate', (filter, update, options) => {
    if (update.$set?.splashLogoPublicId) throw new mongoose.Error.ValidationError()
    return original(filter, update, options)
  })
  assert.equal((await splashUpload(admin.jwt, png, 'image/png')).status, 400)
  mock.mock.restore()
  assert.deepEqual(retired, [uploads[1]])
  const current = await models.Settings.findOne().select('+splashLogoPublicId')
  assert.equal(current.splashLogoPublicId, uploads[0])
  assert.equal(current.splashLogo, first.data.settings.splashLogo)
  await api('POST', '/settings/splash/reset', 200, admin.jwt)
})

test('health and static model references', async () => {
  await api('GET', '/health', 200)
  for (const model of Object.values(models)) model.schema.eachPath((name, field) => {
    if (field.options.ref) assert.ok(models[field.options.ref], model.modelName + '.' + name)
  })
})

test('login, member name, role isolation and logout', async () => {
  const login = await api('POST', '/auth/login', 200, null, credentials)
  assert.ok(login.token)
  assert.equal(login.user.password, undefined)
  await api('GET', '/auth/admin-test', 403, login.token)
  await api('PATCH', '/auth/me', 400, login.token, { role: 'admin' })
  await api('PATCH', '/auth/me', 200, login.token, { name: 'New Name' })
  await api('POST', '/auth/logout', 200, login.token)
  await api('GET', '/auth/me', 401, token)
})

test('registration, email verification and replay prevention', async () => {
  const email = 'fiction@example.invalid'
  await api('POST', '/auth/register', 201, null, { ...credentials, name: 'Fictional User', email })
  await api('POST', '/auth/send-otp', 200, null, { email })
  const otp = mail.match(/>\s*(\d{6})\s*</)[1]
  await api('POST', '/auth/verify-otp', 200, null, { email, otp })
  await api('POST', '/auth/verify-otp', 400, null, { email, otp })
})

test('assignment access, nested exercise and guardian gate', async () => {
  const { record: user, jwt: token } = await fixtureAccount('guardiancheck')
  const admin = id(), trainer = id(), member = id(), exercise = id(), workout = id()
  const approved = { name: 'Example', status: 'Published', approvalStatus: 'Approved',
    reviewedBy: admin, reviewedAt: new Date(), publishedAt: new Date(), publishedBy: admin,
    ageSuitability: 'YouthAppropriate', createdBy: admin, createdByRole: 'admin' }
  await models.Trainer.collection.insertOne({ _id: trainer, name: 'Coach', employmentStatus: 'Active' })
  await models.Member.collection.insertOne({ _id: member, name: 'New Name', email: user.email,
    userId: user._id, status: 'Active', assignedTrainer: trainer, joining: new Date(),
    expiry: new Date(Date.now()+86400000), eligibilityVerifiedAt: new Date(), eligibilityVerifiedBy: admin,
    ageCategory: 'Minor', guardianApprovalStatus: 'Approved', guardianApprovedAt: new Date(), guardianApprovedBy: admin })
  await models.Exercise.collection.insertOne({ ...approved, _id: exercise, instructions: ['Example step'] })
  await models.Workout.collection.insertOne({ ...approved, _id: workout, exercises: [{ order: 1, exercise }] })
  const assignment = id()
  await models.Assignment.collection.insertOne({ _id: assignment, memberId: member, trainerId: trainer,
    status: 'Pending', assignmentType: 'Workout', resourceId: workout })
  const path = '/assignments/' + assignment
  const result = await api('GET', path, 200, token)
  assert.equal(result.assignment.resource.exercises[0].exercise.instructions[0], 'Example step')
  await models.Member.updateOne({ _id: member }, { guardianApprovalStatus: 'Pending' })
  assert.equal((await api('GET', path, 200, token)).assignment.resource, null)
  await api('PATCH', path + '/status', 403, token, { status: 'In Progress' })
})

test('reset code, single-use token and session revocation', async () => {
  const { record: { email }, jwt: token } = await fixtureAccount('resetreplay')
  await api('POST', '/auth/forgot-password', 200, null, { email })
  const otp = mail.match(/>\s*(\d{6})\s*</)[1]
  const { resetToken } = await api('POST', '/auth/verify-reset-otp', 200, null, { email, otp })
  const newPassword = 'SecondOnly!2941'
  const body = { email, newPassword, confirmPassword: newPassword, resetToken }
  await api('POST', '/auth/reset-password', 200, null, body)
  await api('GET', '/auth/me', 401, token)
  await api('POST', '/auth/reset-password', 400, null, body)
})

test('temporary credentials, password change and disabled account', async () => {
  const record = await models.User.create({ name: 'Temp User', email: 'temp@example.invalid',
    isVerified: true, mustChangePassword: true, password: await bcrypt.hash(credentials.password, 4) })
  const jwt = generateToken(record._id)
  await api('GET', '/auth/me', 403, jwt)
  const newPassword = 'SecondOnly!2941'
  const changed = await api('PATCH', '/auth/change-password', 200, jwt, {
    currentPassword: credentials.password, newPassword, confirmPassword: newPassword
  })
  await api('GET', '/auth/me', 401, jwt)
  await api('GET', '/auth/me', 200, changed.token)
  await models.User.updateOne({ _id: record._id }, { isActive: false })
  await api('GET', '/auth/me', 403, changed.token)
})

test('trainer scopes, shared content, progress, feedback, attendance and payments', async () => {
  const account = async (name, role) => models.User.create({
    name, email: name + '@example.invalid', role, password: 'unused', isVerified: true
  })
  const admin = await account('manager','admin')
  const coach = await account('coach','trainer')
  const other = await account('other','trainer')
  const athlete = await account('athlete','member')
  const adminToken = generateToken(admin._id)
  const trainerToken = generateToken(coach._id)
  const otherToken = generateToken(other._id)
  const memberToken = generateToken(athlete._id)
  const plan = await models.Plan.create({ name: 'Month', price: 100, duration: 30 })
  const trainer = id()
  for (const person of [coach, other]) {
    await models.Trainer.collection.insertOne({ _id: person === coach ? trainer : id(),
      name: person.name, userId: person._id, employmentStatus: 'Active', status: 'Active' })
  }
  const member = await models.Member.create({
    userId: athlete._id, name: athlete.name, email: athlete.email, plan: plan._id,
    assignedTrainer: trainer, trainerAssignedAt: new Date(), trainerAssignedBy: admin._id,
    status: 'Active', joining: new Date(Date.now()-86400000), expiry: new Date(Date.now()+86400000),
    eligibilityVerifiedAt: new Date(), eligibilityVerifiedBy: admin._id,
    ageCategory: 'Adult', guardianApprovalStatus: 'NotRequired'
  })
  const memberId = String(member._id)
  const exercise = id()
  await models.Exercise.collection.insertOne({ _id: exercise, name: 'Sample', status: 'Published',
    approvalStatus: 'Approved', reviewedBy: admin._id, reviewedAt: new Date(), publishedBy: admin._id,
    publishedAt: new Date(), ageSuitability: 'YouthAppropriate', createdBy: admin._id, createdByRole: 'admin', __v: 0 })
  const path = '/assignments/library?type=Exercise&memberId=' + memberId
  await api('GET', path, 404, otherToken)
  assert.ok((await api('GET', path, 200, trainerToken)).resources.some(x => x._id === String(exercise)))
  const workout = id()
  const shared = await models.Exercise.collection.findOne({ _id: exercise })
  await models.Workout.collection.insertOne({ ...shared, _id: workout, exercises: [{ order: 1, exercise }] })
  const workouts = path.replace('Exercise', 'Workout') + '&limit=1&search=Sample'
  assert.equal((await api('GET', workouts, 200, trainerToken)).resources[0]._id, String(workout))
  await models.Exercise.updateOne({ _id: exercise }, { status: 'Hidden' })
  assert.equal((await api('GET', workouts, 200, trainerToken)).totalResources, 0)
  await models.Exercise.updateOne({ _id: exercise }, { status: 'Published' })
  const created = await api('POST', '/assignments', 201, trainerToken, {
    memberId, assignmentType: 'Exercise', resourceId: exercise
  })
  const url = '/assignments/' + created.assignment._id
  await api('GET', url, 404, otherToken)
  await api('PATCH', url+'/status', 409, memberToken, { status: 'Completed' })
  for (const status of ['In Progress','Completed']) {
    await api('PATCH', url+'/status', 200, memberToken, { status })
  }
  await api('PATCH', url+'/member-feedback', 200, memberToken, { feedback: 'Finished' })
  await api('PATCH', url+'/trainer-feedback', 200, trainerToken, { feedback: 'Thank you' })
  const mark = { memberId, status: 'Present' }
  const marked = await api('POST', '/attendance/trainer/mark', 201, trainerToken, mark)
  await api('POST', '/attendance/trainer/mark', 409, trainerToken, { ...mark, status: 'Absent' })
  await api('PUT', '/attendance/' + (marked.attendance._id ?? marked.attendance.id), 200, adminToken, { status: 'Absent' })
  const report = await api('GET', '/attendance/me/report', 200, memberToken)
  assert.equal(report.attendance.length, 1)
  assert.equal(report.attendance[0].status, 'Absent')
  const payment = { memberId, method: 'Cash', planId: plan._id }
  const paid = await api('POST', '/payments', 201, adminToken, payment)
  await api('POST', '/payments', 409, adminToken, payment)
  await api('PATCH', '/payments/'+paid.payment._id+'/approve', 200, adminToken, { paymentReceivedConfirmed: true })
  assert.ok((await models.Member.findById(memberId)).expiry > member.expiry)
})

test('member activation cannot target administrators or restore old sessions', async () => {
  const { record: admin } = await fixtureAccount('activationadmin', 'admin')
  const adminToken = generateToken(admin._id)
  const path = '/auth/members/' + user._id + '/status'
  const record = await models.User.findById(user._id)
  const jwt = generateToken(user._id, record.tokenVersion)
  await api('PATCH', path, 403, jwt, { isActive: false })
  await api('PATCH', '/auth/members/'+admin._id+'/status', 409, adminToken, { isActive: false })
  await api('PATCH', path, 200, adminToken, { isActive: false })
  await api('GET', '/auth/me', 403, jwt)
  await api('PATCH', path, 200, adminToken, { isActive: true })
  await api('GET', '/auth/me', 401, jwt)
})

test('Karachi date boundary and expiry extension', async () => {
  const { default: pakistanDate } = await import('../utils/getPakistanDate.js')
  const { default: expiry } = await import('../utils/calculateExpiry.js')
  assert.equal(pakistanDate(new Date('2026-12-31T19:00:00Z')), '2027-01-01')
  assert.equal(pakistanDate(new Date('2026-12-31T18:59:59Z')), '2026-12-31')
  assert.equal(expiry(new Date('2099-12-31T19:00:00Z'), 1).toISOString(), '2100-01-01T19:00:00.000Z')
  assert.throws(() => expiry(null, 0))
})

test('route methods and paths match the frontend reference', async () => {
  const { readFileSync } = await import('node:fs')
  const source = readFileSync('server.js', 'utf8')
  const docs = readFileSync('API_DOCUMENTATION.md', 'utf8')
  const documented = docs.split('\n').filter(line => /^[A-Z]+ \//.test(line)).map(line => line.split(' | ')[0])
  const routes = ['GET /', 'GET /api/health']
  const imports = new Map(Array.from(source.matchAll(/import\s+(\w+)\s+from\s+'\.\/routes\/([^']+)'/g), match => [match[1], match[2]]))
  for (const [, prefix, name] of source.matchAll(/app\.use\(\s*'([^']+)',\s*(\w+Routes)\s*\)/g)) {
    const { default: router } = await import('../routes/' + imports.get(name))
    for (const { route } of router.stack) {
      if (!route) continue
      for (const method of Object.keys(route.methods)) {
        routes.push(method.toUpperCase() + ' ' + prefix + (route.path === '/' ? '' : route.path))
      }
    }
  }
  assert.deepEqual(routes.sort(), documented.sort())
})

test('documented routes enforce CORS, anonymous access and excluded roles', async () => {
  const { readFileSync } = await import('node:fs')
  const routes = readFileSync('API_DOCUMENTATION.md', 'utf8').split('\n')
    .filter(line => /^[A-Z]+ \//.test(line))
  const actors = {
    A: await fixtureAccount('routeadmin', 'admin'),
    T: await fixtureAccount('routetrainer', 'trainer'),
    M: await fixtureAccount('routemember')
  }
  const origin = 'https://example.invalid'
  const failures = []
  for (const line of routes) {
    const [label, access] = line.split(' | ')
    const [method, path] = label.split(' ')
    const url = new URL(path.replace(/:\w+/g, () => id().toString()), base)
    const cors = await fetch(url, { method: 'OPTIONS', headers: {
      Origin: origin, 'Access-Control-Request-Method': method,
      'Access-Control-Request-Headers': 'authorization,content-type,if-none-match'
    } })
    assert.equal(cors.status, 204, label)
    assert.equal(cors.headers.get('access-control-allow-origin'), origin, label)
    assert.ok(cors.headers.get('access-control-allow-methods').split(',').includes(method), label)
    const allowed = cors.headers.get('access-control-allow-headers').toLowerCase().split(/,\s*/)
    for (const header of ['authorization','content-type','if-none-match']) assert.ok(allowed.includes(header), label)

    async function check(role, jwt, statuses) {
      const response = await fetch(url, {
        method, redirect: 'error', headers: {
          Origin: origin, 'Content-Type': 'application/json',
          ...(jwt && { Authorization: 'Bearer ' + jwt })
        },
        ...(method !== 'GET' && { body: '{}' })
      })
      await response.arrayBuffer()
      if (!statuses.includes(response.status)) failures.push([label, role, response.status])
      assert.equal(response.headers.get('access-control-allow-origin'), origin, label)
      assert.match(response.headers.get('x-robots-tag'), /noindex/, label)
      if (access !== 'Public' || method !== 'GET' || !response.ok) {
        assert.match(response.headers.get('cache-control'), /no-store/, label)
      }
    }
    if (access === 'Public') {
      // Public detail probes use nonexistent IDs. Never issue valid recovery or signup requests here.
      const statuses = method === 'GET' ? [path.includes(':') ? 404 : 200]
        : path === '/api/chatbot/message' ? [400, 503] : [400]
      await check('anonymous', null, statuses)
    } else {
      await check('anonymous', null, [401])
      for (const [role, actor] of Object.entries(actors)) {
        if (!access.includes(role)) await check(role, actor.jwt, [403])
      }
    }
  }
  assert.deepEqual(failures, [])
})

test('guardian links honor explicit paths and reject unsafe or ambiguous destinations', async () => {
  const { guardianApprovalUrl } = await import('../utils/sendGuardianApprovalEmail.js')
  const original = process.env.FRONTEND_URL
  try {
    process.env.FRONTEND_URL = 'https://one.invalid,https://two.invalid'
    assert.equal(guardianApprovalUrl(), null)
    process.env.GUARDIAN_APPROVAL_URL = 'https://one.invalid/guardian'
    assert.equal(guardianApprovalUrl().href, 'https://one.invalid/guardian')
    process.env.FRONTEND_URL = original
    for (const bad of ['bad url', 'http://localhost:5173', 'https://user@example.invalid',
      'https://example.invalid/#fragment', 'http://example.invalid']) {
      process.env.GUARDIAN_APPROVAL_URL = bad
      assert.equal(guardianApprovalUrl(), null)
    }
  } finally {
    process.env.FRONTEND_URL = original
    delete process.env.GUARDIAN_APPROVAL_URL
  }
})

test('minor joins, guardian consents, admin verifies', async () => {
  const child = await models.User.create({ name: 'Example Child', email: 'child@example.invalid', password: 'unused', isVerified: true })
  const jwt = generateToken(child._id)
  const { jwt: admin } = await fixtureAccount('guardianadmin', 'admin')
  const plan = await models.Plan.create({ name: 'Guardian plan', duration: 30, price: 100 })
  await api('POST', '/members/join', 201, jwt, { phone: '03000000000', plan: plan._id, age: 16 })
  const prefix = '/guardian-approval/'
  const details = {
    guardianName: 'Example Guardian', guardianEmail: 'guardian@example.invalid', relationship: 'Legal Guardian'
  }
  const original = process.env.FRONTEND_URL
  try {
    process.env.FRONTEND_URL = original + ',https://another.invalid'
    await api('POST', prefix+'request', 503, jwt, details)
    assert.equal(await models.GuardianApproval.countDocuments({ userId: child._id }), 0)
  } finally {
    process.env.FRONTEND_URL = original
  }
  const request = await api('POST', prefix+'request', 201, jwt, details)
  assert.match(mail, /href="https:\/\/example\.invalid\/#action=guardian-approval&amp;token=[a-f0-9]{64}"/)
  const token = mail.match(/token=([a-f0-9]{64})/)[1]
  const path = prefix + request.guardianApproval.id + '/finalize'
  const confirmation = { guardianIdentityVerified: true, ageCategoryVerified: true }
  await api('PATCH', path, 409, admin, confirmation)
  await api('POST', prefix+'respond', 200, null, { token, decision: 'approve' })
  await api('PATCH', path, 200, admin, confirmation)
  const childMember = await models.Member.findOne({ userId: child._id })
  assert.equal(childMember.guardianApprovalStatus, 'Approved')
  const { settings } = await api('GET', policyPath, 200, admin)
  await api('PUT', policyPath, 200, admin, { ...settings, mode: 'Automatic' })
  try {
    const cash = { memberId: childMember.id, planId: plan.id, method: 'Cash' }
    await api('POST', '/payments', 403, jwt, cash)
    await api('POST', '/payments', 400, admin, cash)
    const managed = { guardianManagedPaymentConfirmed: true }
    const { payment } = await api('POST', '/payments', 201, admin, { ...cash, ...managed })
    const approve = '/payments/' + payment._id + '/approve'
    await api('PATCH', approve, 400, admin, confirmFunds)
    assert.equal((await api('PATCH', approve, 200, admin, { ...confirmFunds, ...managed })).activated, true)
    const me = await api('GET', '/auth/me', 200, jwt)
    assert.equal(me.membership.application.method, 'Automatic')
    assert.equal(me.membership.canSubmitPayment, false)
    await api('PATCH', '/members/' + childMember.id + '/eligibility', 409, admin,
      { ageCategory: 'Adult', eligibilityConfirmed: true })
  } finally {
    await api('PUT', policyPath, 200, admin, settings)
  }
})

test('exercise draft, withdrawal, publication and re-review', async () => {
  const { jwt: admin } = await fixtureAccount('exerciseadmin', 'admin')
  const { jwt: trainer, record } = await fixtureAccount('exerciseauthor', 'trainer')
  await models.Trainer.create({ userId: record._id, name: record.name, email: record.email,
    specialization: 'Mobility', experience: 2, availability: 'Morning' })
  const created = await api('POST', '/exercises', 201, trainer, {
    name: 'Example Movement', category: 'Mobility', difficulty: 'Beginner',
    description: 'Example description', instructions: ['Example instruction'], safetyTips: 'Example precautions'
  })
  const path = '/exercises/'+created.exercise._id
  await api('PATCH', path+'/submit', 200, trainer)
  await api('PATCH', path+'/withdraw', 200, trainer)
  await api('PATCH', path+'/submit', 200, trainer)
  await api('PATCH', path+'/review', 200, admin, { decision: 'Approved', ageSuitability: 'YouthAppropriate' })
  await api('PATCH', path+'/status', 200, admin, { status: 'Published' })
  await api('GET', path, 200)
  await api('PATCH', path+'/re-review', 200, trainer)
  await api('GET', path, 404)
})

async function fixtureAccount(name, role = 'member', flags = {}) {
  const record = await models.User.create({
    name, email: name + '@example.invalid', role, isVerified: true,
    password: await bcrypt.hash(credentials.password, 4), ...flags
  })
  return { record, jwt: generateToken(record._id, record.tokenVersion) }
}

async function fixtureMembership(name) {
  const admin = await fixtureAccount(name + 'admin', 'admin')
  const member = await fixtureAccount(name)
  const plan = await models.Plan.create({ name: name + ' plan', duration: 30, price: 1200 })
  const profile = await models.Member.create({
    userId: member.record._id, name, email: member.record.email, plan: plan._id,
    joining: new Date(Date.now() - 86400000), expiry: new Date(Date.now() + 86400000),
    status: 'Active', ageCategory: 'Adult', guardianApprovalStatus: 'NotRequired',
    eligibilityVerifiedBy: admin.record._id, eligibilityVerifiedAt: new Date()
  })
  return { admin, member, plan, profile }
}

test('disabled accounts get the generic recovery response without an email', async () => {
  const { record } = await fixtureAccount('disabled', 'member', { isActive: false })
  mail = null
  const response = await api('POST', '/auth/forgot-password', 200, null, { email: record.email })
  assert.ok(response.message)
  assert.equal(mail, null)
  assert.equal(await models.PasswordReset.countDocuments({ userId: record._id }), 0)
})

test('a password change revokes outstanding email recovery tokens', async () => {
  const { record, jwt } = await fixtureAccount('recovery')
  const { email } = record
  await api('POST', '/auth/forgot-password', 200, null, { email })
  const otp = mail.match(/>\s*(\d{6})\s*</)[1]
  const { resetToken } = await api('POST', '/auth/verify-reset-otp', 200, null, { email, otp })
  const newPassword = 'NewPassword!2419'
  const updated = await api('PATCH', '/auth/change-password', 200, jwt, {
    currentPassword: credentials.password, newPassword, confirmPassword: newPassword
  })
  await api('POST', '/auth/reset-password', 400, null, {
    email, resetToken, newPassword: credentials.password, confirmPassword: credentials.password
  })
  await api('GET', '/auth/me', 200, updated.token)
})

test('trainer onboarding, transfer, profile access, notifications and account status', async () => {
  const { admin, member, profile } = await fixtureMembership('onboarding')
  const login = { email: 'newcoach@example.invalid', password: credentials.password }
  const details = { name: 'First Coach', specialization: 'Mobility', experience: 3, availability: 'Morning' }
  const { trainer } = await api('POST', '/trainers', 201, admin.jwt, details)
  const path = '/trainers/' + trainer._id
  await api('POST', path+'/account', 400, admin.jwt, login)
  const linked = await api('POST', path+'/account', 201, admin.jwt, {
    ...login, emailOwnershipConfirmed: true
  })
  assert.equal(linked.trainer.account.mustChangePassword, true)
  assert.equal(linked.trainer.account.password, undefined)
  const first = await api('POST', '/auth/login', 200, null, login)
  await api('GET', '/trainers/me/dashboard', 403, first.token)
  const newPassword = 'CoachNewPassword!24'
  const changed = await api('PATCH', '/auth/change-password', 200, first.token, {
    currentPassword: login.password, newPassword, confirmPassword: newPassword
  })
  const coach = changed.token
  await api('PUT', '/trainers/me/profile', 200, coach, { bio: 'Test profile' })
  const memberIds = [String(profile._id)]
  await api('PUT', path+'/members', 200, admin.jwt, { memberIds })
  const mine = await api('GET', '/members/me/trainer', 200, member.jwt)
  assert.equal(mine.trainer._id, trainer._id)
  assert.equal(mine.trainer.email, undefined)
  assert.equal((await api('GET', '/trainers/me/dashboard', 200, coach)).dashboard.stats.activeMembers, 1)
  const { notifications } = await api('GET', '/notifications?type=TrainerAssigned', 200, member.jwt)
  const notification = '/notifications/' + notifications[0]._id
  await api('GET', notification, 404, coach)
  await api('PATCH', notification+'/read', 404, coach)
  await api('PATCH', notification+'/read', 200, member.jwt)
  assert.equal((await api('GET', '/notifications/unread-count', 200, member.jwt)).unreadCount, 0)
  const other = await api('POST', '/trainers', 201, admin.jwt, {
    ...details, name: 'Second Coach', email: 'secondcoach@example.invalid',
    password: login.password, createLoginAccount: true, emailOwnershipConfirmed: true
  })
  const transfer = '/trainers/' + other.trainer._id + '/members'
  await api('PUT', transfer, 409, admin.jwt, { memberIds })
  await api('PATCH', path+'/employment', 409, admin.jwt, { employmentStatus: 'Inactive' })
  await api('PUT', transfer, 200, admin.jwt, { memberIds, allowTransfer: true })
  await api('GET', '/trainers/me/members/'+profile._id, 404, coach)
  await api('POST', '/attendance/trainer/mark', 404, coach, { memberId: profile._id, status: 'Present' })
  await api('PATCH', path+'/account/status', 200, admin.jwt, { isActive: false })
  await api('GET', '/trainers/me/dashboard', 403, coach)
  await api('PATCH', path+'/account/status', 200, admin.jwt, { isActive: true })
  await api('GET', '/trainers/me/dashboard', 401, coach)
})

test('payment approval, rejection, concurrent renewal and history isolation', async () => {
  const { admin, member, profile, plan } = await fixtureMembership('payer')
  const other = await fixtureMembership('unrelated')
  const payment = { method: 'Cash', planId: plan._id, memberId: other.profile._id }
  const { payment: pending } = await api('POST', '/payments', 201, member.jwt, payment)
  assert.equal(pending.memberId, String(profile._id))
  const path = '/payments/' + pending._id
  await api('GET', path, 404, other.member.jwt)
  await api('PATCH', path+'/approve', 403, member.jwt, { paymentReceivedConfirmed: true })
  await api('PATCH', path+'/approve', 400, admin.jwt, {})
  await api('PATCH', path+'/reject', 200, admin.jwt, { reason: 'Incorrect reference' })
  await api('PATCH', path+'/approve', 409, admin.jwt, { paymentReceivedConfirmed: true })
  const { payment: next } = await api('POST', '/payments', 201, member.jwt, payment)
  const approve = () => fetch(base + '/payments/' + next._id + '/approve', {
    method: 'PATCH', headers: { Authorization: 'Bearer '+admin.jwt, 'Content-Type': 'application/json' },
    body: JSON.stringify({ paymentReceivedConfirmed: true })
  })
  const responses = await Promise.all([approve(), approve()])
  assert.deepEqual(responses.map(res => res.status).sort(), [200, 409])
  const full = await api('GET', '/payments/my-payments', 200, member.jwt)
  const page = await api('GET', '/payments/my-payments?limit=1&page=2', 200, member.jwt)
  assert.equal(full.payments.length, 2)
  assert.equal(page.totalPages, 2)
  assert.equal(page.payments[0]._id, full.payments[1]._id)
  await api('GET', '/payments/my-payments?limit=101', 400, member.jwt)
  const saved = await models.Member.findById(profile._id)
  assert.equal(saved.expiry.getTime(), profile.expiry.getTime() + 30 * 86400000)
  await api('GET', '/payments/'+next._id+'/receipt', 200, member.jwt)
  await api('GET', '/payments/'+next._id+'/receipt', 404, other.member.jwt)
})

test('future verification and expiry agree across profile, login, admin reports and trainer views', async () => {
  const { admin, member, profile } = await fixtureMembership('membershipstatus')
  const coach = await fixtureAccount('timedcoach', 'trainer')
  const trainer = await models.Trainer.create({
    userId: coach.record._id, name: 'Example Coach', specialization: 'Mobility',
    experience: 1, availability: 'Afternoons', email: coach.record.email
  })
  const future = new Date(Date.now() + 86400000)
  await models.Member.updateOne({ _id: profile._id }, {
    assignedTrainer: trainer._id, trainerAssignedAt: new Date(), eligibilityVerifiedAt: future
  })
  const login = await api('POST', '/auth/login', 200, null, {
    email: member.record.email, password: credentials.password
  })
  assert.equal(login.user.membershipStatus, 'Pending')
  assert.equal(login.user.hasActiveMembership, false)
  assert.equal((await api('GET', '/auth/me', 200, member.jwt)).user.membershipStatus, 'Pending')
  assert.equal((await api('GET', '/members/me/membership', 200, member.jwt)).membershipStatus, 'Pending')
  assert.equal((await api('GET', '/members/me/trainer', 200, member.jwt)).hasTrainer, false)
  const search = '/members?search=membershipstatus&membershipStatus='
  assert.equal((await api('GET', search+'Pending', 200, admin.jwt)).totalMembers, 1)
  assert.equal((await api('GET', search+'Active', 200, admin.jwt)).totalMembers, 0)
  assert.equal((await api('GET', '/trainers/me/members', 200, coach.jwt)).totalMembers, 0)
  assert.equal((await api('GET', '/trainers/me/dashboard', 200, coach.jwt)).dashboard.stats.activeMembers, 0)
  assert.equal((await api('GET', '/attendance/trainer/daily', 200, coach.jwt)).totalMembers, 0)
  await api('POST', '/attendance/trainer/mark', 403, coach.jwt, { memberId: profile._id, status: 'Absent' })
  await models.Member.updateOne({ _id: profile._id }, { eligibilityVerifiedAt: new Date() })
  const active = await api('GET', search+'Active', 200, admin.jwt)
  assert.equal(active.members[0].membershipStatus, 'Active')
  assert.equal((await api('GET', '/trainers/me/members', 200, coach.jwt)).members[0].hasActiveMembership, true)
  await models.Member.updateOne({ _id: profile._id }, { expiry: new Date(Date.now() - 1000) })
  const expired = await api('GET', search+'Expired', 200, admin.jwt)
  assert.equal(expired.members[0].membershipStatus, 'Expired')
  assert.equal(expired.members[0].status, 'Active')
  assert.equal((await api('GET', '/members/me/membership', 200, member.jwt)).membershipStatus, 'Expired')
})

test('complaint response and payment settings stay private', async () => {
  const { admin, member, profile } = await fixtureMembership('privacy')
  const other = await fixtureMembership('independent')
  const { complaint } = await api('POST', '/complaints', 201, member.jwt, {
    subject: 'Opening times', description: 'Please confirm the weekend timetable.', category: 'Other'
  })
  const path = '/complaints/' + complaint._id
  await api('GET', path, 404, other.member.jwt)
  await api('PATCH', path, 400, admin.jwt, { status: 'Resolved' })
  await api('PATCH', path, 200, admin.jwt, { status: 'Resolved', response: 'Updated the opening hours.' })
  const own = (await api('GET', path, 200, member.jwt)).complaint
  assert.equal(own.respondedBy, undefined)
  assert.equal(own.status, 'Resolved')
  const settings = {
    jazzCashNumber: '', easyPaisaNumber: '', bankName: 'Example Bank',
    bankAccountNumber: 'EXAMPLE1234', bankAccountTitle: 'Test Gym'
  }
  await api('PUT', '/settings/payment', 200, admin.jwt, settings)
  await api('PUT', '/settings', 200, admin.jwt, { gymName: 'Fictional FitGym' })
  const publicView = await api('GET', '/settings', 200)
  assert.equal(publicView.settings.gymName, 'Fictional FitGym')
  assert.equal(publicView.settings.bankAccountNumber, undefined)
  assert.equal((await api('GET', '/settings/payment', 200, member.jwt)).paymentSettings.bankName, settings.bankName)
  await models.Member.updateOne({ _id: profile._id }, {
    ageCategory: 'Minor', guardianApprovalStatus: 'Approved',
    guardianApprovedBy: admin.record._id, guardianApprovedAt: new Date()
  })
  await api('GET', '/settings/payment', 403, member.jwt)
  const payment = { memberId: profile._id, planId: profile.plan, method: 'Cash' }
  await api('POST', '/payments', 403, member.jwt, payment)
  await api('POST', '/payments', 400, admin.jwt, payment)
  const { payment: pending } = await api('POST', '/payments', 201, admin.jwt, {
    ...payment, guardianManagedPaymentConfirmed: true
  })
  await api('PATCH', '/payments/'+pending._id+'/approve', 400, admin.jwt, { paymentReceivedConfirmed: true })
})

test('workout and diet publication, member assignment details and withdrawn content', async () => {
  const { admin, member, profile } = await fixtureMembership('library')
  const coach = await fixtureAccount('librarycoach', 'trainer')
  const trainer = await models.Trainer.create({
    userId: coach.record._id, name: 'Library Coach', specialization: 'Mobility',
    experience: 2, availability: 'Morning', email: coach.record.email
  })
  await api('PUT', '/trainers/'+trainer._id+'/members', 200, admin.jwt, { memberIds: [profile._id] })
  const review = { decision: 'Approved', ageSuitability: 'YouthAppropriate' }
  const publish = async (root, key, body) => {
    const data = await api('POST', root, 201, admin.jwt, body)
    const path = root+'/'+data[key]._id
    await api('PATCH', path+'/submit', 200, admin.jwt)
    await api('PATCH', path+'/review', 403, coach.jwt, review)
    if (key === 'workout') await api('PATCH', path+'/review', 400, admin.jwt, review)
    await api('PATCH', path+'/review', 200, admin.jwt,
      key === 'workout' ? { ...review, customExercisesReviewed: true } : review)
    await api('PATCH', path+'/status', 200, admin.jwt, { status: 'Published' })
    return data[key]._id
  }
  const example = { name: 'Example movement', category: 'Mobility', difficulty: 'Beginner',
    equipment: 'None', description: 'Example text', instructions: ['First step'], safetyTips: 'Example precautions' }
  const exercise = await publish('/exercises', 'exercise', example)
  const workout = await publish('/workouts', 'workout', {
    name: 'Example workout', description: 'Reviewed sequence', category: 'Mobility',
    warmUp: 'Example warm-up', coolDown: 'Example cool-down', safetyTips: 'Example safety guidance',
    exercises: [{ exercise, restGuidance: 'Example rest guidance' },
      { customExercise: { ...example, name: 'Custom movement' } }]
  })
  const meal = { name: 'Example meal', ingredients: ['Sample ingredient'],
    description: 'Example meal description', allergyNotes: 'Sample allergen information' }
  const diet = await publish('/diet-plans', 'dietPlan', {
    name: 'Example guide', description: 'Example description', category: 'Balanced Meals',
    meals: [meal], nutritionTips: 'Example nutrition information', allergyNotes: 'Example allergy information'
  })
  for (const path of ['/workouts/public/'+workout, '/workouts/public?search=Example']) {
    const data = await api('GET', path, 200)
    const visible = data.workout ?? data.workouts.find(item => item._id === workout)
    assert.equal(visible.reviewedBy, undefined)
    if (data.workout) {
      assert.equal(visible.exercises[0].exercise.name, example.name)
      assert.equal(visible.exercises[1].customExercise.reviewedBy, undefined)
    }
  }
  const listing = await api('GET', '/workouts?search=Example', 200, member.jwt)
  const step = listing.workouts.find(item => item._id === workout).exercises[0].exercise
  assert.equal(step.name, example.name)
  assert.equal(step._doc, undefined)
  const assign = async (assignmentType, resourceId) => {
    const { assignment } = await api('POST', '/assignments', 201, coach.jwt, {
      assignmentType, resourceId, memberId: profile._id
    })
    return '/assignments/' + assignment._id
  }
  const workoutPath = await assign('Workout', workout)
  const dietPath = await assign('DietPlan', diet)
  const details = async path => (await api('GET', path, 200, member.jwt)).assignment.resource
  const sequence = await details(workoutPath)
  assert.equal(sequence.exercises[0].exercise.instructions[0], 'First step')
  assert.equal(sequence.exercises[1].customExercise.name, 'Custom movement')
  assert.equal(sequence.exercises[1].order, 2)
  assert.equal(sequence.exercises[0].restGuidance, 'Example rest guidance')
  assert.equal(sequence.requiresSupervision, true)
  const guide = await details(dietPath)
  assert.deepEqual(guide.meals[0].ingredients, meal.ingredients)
  assert.equal(guide.meals[0].allergyNotes, meal.allergyNotes)
  assert.equal(guide.nutritionTips, 'Example nutrition information')
  await api('PATCH', '/diet-plans/'+diet+'/re-review', 200, admin.jwt)
  await api('PATCH', '/exercises/'+exercise+'/re-review', 200, admin.jwt)
  assert.equal(await details(workoutPath), null)
  assert.equal(await details(dietPath), null)
  await api('GET', '/workouts/public/'+workout, 404)
})

test('assignment changes reject an intervening transfer and roll back related writes', async t => {
  const { admin, member, profile } = await fixtureMembership('transfer')
  const coach = await fixtureAccount('transfercoach', 'trainer')
  const replacement = await fixtureAccount('transferreplacement', 'trainer')
  const createTrainer = account => models.Trainer.create({
    userId: account.record._id, name: account.record.name, specialization: 'Mobility',
    experience: 2, availability: 'Morning', email: account.record.email
  })
  const first = await createTrainer(coach)
  const second = await createTrainer(replacement)
  await api('PUT', '/trainers/'+first._id+'/members', 200, admin.jwt, { memberIds: [profile._id] })
  const exercise = id()
  await models.Exercise.collection.insertOne({
    _id: exercise, name: 'Transfer Example', approvalStatus: 'Approved', status: 'Published',
    reviewedBy: admin.record._id, reviewedAt: new Date(), publishedBy: admin.record._id,
    publishedAt: new Date(), ageSuitability: 'YouthAppropriate', __v: 0
  })
  const { assignment } = await api('POST', '/assignments', 201, coach.jwt, {
    memberId: profile._id, assignmentType: 'Exercise', resourceId: exercise
  })
  const path = '/assignments/' + assignment._id
  await api('PUT', path, 200, coach.jwt, { title: 'Reviewed title' })
  const original = mongoose.connection.transaction.bind(mongoose.connection)
  t.mock.method(mongoose.connection, 'transaction', async function (...args) {
    // Transfer after the controller's initial checks, immediately before its transaction.
    await models.Member.updateOne({ _id: profile._id }, { assignedTrainer: second._id })
    return original(...args)
  }, { times: 1 })
  await api('PUT', path, 409, coach.jwt, { title: 'Stale change' })
  assert.equal((await models.Assignment.findById(assignment._id)).title, 'Reviewed title')
  assert.equal(await models.Notification.countDocuments({
    referenceId: assignment._id, type: 'AssignmentUpdated', recipientId: member.record._id
  }), 1)
  await api('PATCH', path+'/cancel', 404, coach.jwt, { reason: 'Moved' })
  await api('PATCH', path+'/cancel', 200, admin.jwt, { reason: 'Reassigned' })
  const cancelled = await api('GET', path, 200, member.jwt)
  assert.equal(cancelled.assignment.status, 'Cancelled')
  assert.equal(cancelled.assignment.resource, null)
})

test('JWT expiry, CORS and malformed JSON return consistent errors', async () => {
  const { default: jwt } = await import('jsonwebtoken')
  const expired = jwt.sign({ userId: String(user._id), tokenVersion: 0 }, process.env.JWT_SECRET, {
    issuer: 'fitgym-pro', audience: 'fitgym-pro-users', expiresIn: -60
  })
  await api('GET', '/auth/me', 401, expired)
  const blocked = await fetch(base+'/plans', { headers: { Origin: 'https://other.invalid' } })
  assert.equal(blocked.status, 403)
  assert.equal(blocked.headers.get('access-control-allow-origin'), null)
  const allowed = await fetch(base+'/plans', { headers: { Origin: process.env.FRONTEND_URL } })
  assert.equal(allowed.headers.get('access-control-allow-origin'), process.env.FRONTEND_URL)
  const broken = await fetch(base+'/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  })
  assert.equal(broken.status, 400)
  assert.deepEqual(await broken.json(), { success: false, message: 'Invalid JSON request body' })
})

test('gallery upload validation, public visibility and replacement cleanup with mock media', async t => {
  const { default: cloudinary } = await import('../config/cloudinary.js')
  const { Writable } = await import('node:stream')
  const admin = await fixtureAccount('mediaadmin', 'admin')
  const uploads = [], cleanup = []
  t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
    uploads.push(options)
    const publicId = options.folder + '/fixture-' + uploads.length
    return new Writable({
      write(chunk, encoding, done) { done() },
      final(done) {
        callback(null, { public_id: publicId, secure_url: 'https://res.cloudinary.com/test/image/upload/' + publicId + '.png' })
        done()
      }
    })
  })
  t.mock.method(cloudinary.uploader, 'destroy', async publicId => {
    cleanup.push(publicId)
    return { result: 'ok' }
  })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  async function upload(path, image, status) {
    const body = new FormData()
    body.set('title', 'Gallery test')
    body.set('image', new Blob([image], { type: 'image/png' }), 'test.png')
    const response = await fetch(base + path, {
      method: path === '/gallery' ? 'POST' : 'PUT',
      headers: { Authorization: 'Bearer '+admin.jwt }, body
    })
    const data = await response.json()
    assert.equal(response.status, status, data.message)
    return data
  }
  await upload('/gallery', Buffer.from('incorrect image signature'), 415)
  assert.equal(uploads.length, 0)
  const { gallery } = await upload('/gallery', png, 201)
  assert.equal(gallery.publicId, undefined)
  const path = '/gallery/' + gallery._id
  assert.equal((await upload(path, png, 200)).cleanupPending, false)
  assert.deepEqual(cleanup, ['fitgym-pro/gallery/fixture-1'])
  assert.equal((await api('GET', '/gallery', 200)).gallery[0].publicId, undefined)
  await api('PUT', path, 200, admin.jwt, { status: 'Hidden' })
  assert.equal((await api('GET', '/gallery', 200)).totalImages, 0)
})

test('payment evidence is private and delivered only to the owner or an administrator', async t => {
  const { default: cloudinary } = await import('../config/cloudinary.js')
  const { member, admin, profile, plan } = await fixtureMembership('proofowner')
  const other = await fixtureMembership('proofother')
  const proof = await models.Payment.create({
    memberId: profile._id, memberName: profile.name, method: 'Bank Transfer', amount: plan.price,
    planId: plan._id, requestedPlan: plan.name, duration: plan.duration,
    paymentProof: { publicId: 'fitgym-pro/payments/proofs/example', version: 1, format: 'png' }
  })
  const path = '/payments/' + proof._id
  const result = await api('GET', path, 200, member.jwt)
  assert.equal(result.payment.paymentProof, undefined)
  assert.equal(result.payment.hasPaymentProof, true)
  const proofUrl = 'https://example.invalid/proof'
  const calls = []
  t.mock.method(cloudinary, 'url', (publicId, options) => {
    calls.push({ publicId, options })
    return proofUrl
  })
  const original = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url === proofUrl) return new Response(Buffer.from('sample proof'))
    if (String(url).startsWith(base + '/')) return original(url, opts)
    throw new Error('Unexpected external request')
  })
  await api('GET', path+'/proof', 404, other.member.jwt)
  assert.equal(calls.length, 0)
  for (const account of [member, admin]) {
    const res = await fetch(base + path + '/proof', { headers: { Authorization: 'Bearer '+account.jwt } })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'image/png')
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.equal(await res.text(), 'sample proof')
  }
  assert.equal(calls.length, 2)
  assert.equal(calls[0].options.type, 'authenticated')
  assert.equal(calls[0].options.sign_url, true)
})

test('chatbot context only includes public, reviewed content and available staff', async () => {
  const { getChatbotContext } = await import('../utils/chatbotContext.js')
  const reviewer = id()
  const approved = { status: 'Published', approvalStatus: 'Approved', ageSuitability: 'YouthAppropriate',
    publishedBy: reviewer, reviewedBy: reviewer, publishedAt: new Date(), reviewedAt: new Date() }
  const exercise = id()
  await models.Exercise.collection.insertMany([
    { ...approved, _id: exercise, name: 'Public test exercise', updatedAt: new Date(Date.now() - 60000) },
    { ...approved, name: 'No reviewer', reviewedBy: null }
  ])
  await models.Trainer.collection.insertOne({ name: 'Former trainer', status: 'Available', employmentStatus: 'Inactive' })
  await models.DietPlan.collection.insertOne({ ...approved, name: 'Restricted guide', ageSuitability: 'AdultsOnly' })
  await models.Workout.collection.insertOne({ ...approved, name: 'Public test workout', description: 'Description',
    exercises: [{ exercise, order: 1 }], warmUp: 'Warm-up', coolDown: 'Cool-down', safetyTips: 'Precautions' })
  const context = await getChatbotContext()
  assert.ok(context.workouts.some(w => w.name === 'Public test workout'))
  assert.ok(!context.trainers.some(t => t.name === 'Former trainer'))
  assert.ok(!context.dietPlans.some(d => d.name === 'Restricted guide'))
  assert.ok(!context.exercises.some(e => e.name === 'No reviewer'))
  await models.Exercise.updateOne({ _id: exercise }, { status: 'Hidden' })
  assert.ok(!(await getChatbotContext()).workouts.some(w => w.name === 'Public test workout'))
  const status = await api('GET', '/chatbot/status', 200)
  assert.equal(status.enabled, false)
  await api('POST', '/chatbot/message', 503, null, { message: 'Opening hours' })
  process.env.CHATBOT_ENABLED = 'true'
  try {
    const reply = await api('POST', '/chatbot/message', 200, null, { message: 'Opening hours' })
    assert.equal(reply.source, 'fallback')
    assert.ok(reply.reply)
  } finally {
    process.env.CHATBOT_ENABLED = 'false'
  }
})

test('disabling and restoring access invalidates an unverified recovery code', async () => {
  const { record } = await fixtureAccount('resetcode')
  const admin = await fixtureAccount('resetadmin', 'admin')
  const { email } = record
  await api('POST', '/auth/forgot-password', 200, null, { email })
  const otp = mail.match(/>\s*(\d{6})\s*</)[1]
  for (const isActive of [false, true]) {
    await api('PATCH', '/auth/members/'+record._id+'/status', 200, admin.jwt, { isActive })
  }
  await api('POST', '/auth/verify-reset-otp', 400, null, { email, otp })
})

test('the public library requires review and publication evidence', async () => {
  const approved = {
    approvalStatus: 'Approved', status: 'Published', ageSuitability: 'YouthAppropriate',
    reviewedBy: id(), reviewedAt: new Date()
  }
  for (const [model, url] of [[models.Exercise, 'exercises'], [models.DietPlan, 'diet-plans']]) {
    const key = id()
    await model.collection.insertOne({ ...approved, name: 'Missing publisher', _id: key })
    await api('GET', '/'+url+'/public/'+key, 404)
  }
})

test('registration limiter returns a JSON response after its per-IP allowance', async () => {
  // Use a separate fictional proxy client so the other tests keep their own counters.
  const send = () => fetch(base + '/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.70' },
    body: '{}'
  })
  for (let i = 0; i < 10; i++) {
    assert.equal((await send()).status, 400)
  }
  const limited = await send()
  assert.equal(limited.status, 429)
  assert.equal((await limited.json()).success, false)
  assert.ok(limited.headers.get('retry-after'))
})

test('marketing permissions, URL validation and conditional caching', async () => {
  const admin = await fixtureAccount('marketingadmin', 'admin')
  const path = '/settings/marketing'
  const body = { seoTitle: 'Software', websiteUrl: 'https://example.org', socialMediaLinks: ['https://example.org/social'] }
  await api('PUT', path, 401, null, body)
  const other = await fixtureAccount('marketingmember')
  await api('PUT', path, 403, other.jwt, body)
  for (const invalid of [{ websiteUrl: 'javascript:alert(1)' }, { socialMediaLinks: ['https://user@example.org'] },
    { seoTitle: 'Invisible\u0085control' }, { socialShareImage: 'https://example.org/a\u007fb.jpg' },
    { bankName: 'test' }, { publicPhone: 'abc' }]) await api('PUT', path, 400, admin.jwt, invalid)
  await api('PUT', path, 200, admin.jwt, body)
  const first = await fetch(base + path)
  assert.match(first.headers.get('cache-control'), /must-revalidate/)
  assert.equal((await first.json()).settings.seoTitle, body.seoTitle)
  const headers = { 'If-None-Match': first.headers.get('etag'), 'Cache-Control': 'max-age=0' }
  assert.equal((await fetch(base + path, { headers })).status, 304)
  await api('PUT', path, 200, admin.jwt, { seoTitle: 'Updated' })
  assert.equal((await fetch(base + path, { headers })).status, 200)
  const privateRead = await fetch(base + path, { headers: { Authorization: 'Bearer ' + admin.jwt } })
  assert.match(privateRead.headers.get('cache-control'), /no-store/)
})

test('gallery pages expose published images and safe variants', async () => {
  const image = 'https://res.cloudinary.com/test/image/upload/v123/fitgym/pic.jpg'
  await models.Gallery.create(['Hidden','Published','Published'].map((status, displayOrder) =>
    ({ title: 'Picture', status, displayOrder, image, publicId: 'secret' })))
  const first = await api('GET', '/gallery?limit=1', 200)
  assert.equal(first.pagination.hasMore, true)
  assert.equal(first.gallery[0].displayOrder, 1)
  assert.equal(first.gallery[0].publicId, undefined)
  assert.match(first.gallery[0].imageSources[0].url, /f_auto,q_auto:good,c_limit,w_320/)
  assert.equal((await api('GET', '/gallery?page=2&limit=1', 200)).pagination.hasMore, false)
  await api('GET', '/gallery?limit=101', 400)
})

test('gym SEO uses existing contact fields, stays separate from software, and preserves cache boundaries', async () => {
  const { jwt } = await fixtureAccount('gymseo', 'admin')
  const trainer = await fixtureAccount('gymseotrainer', 'trainer')
  const data = {
    seoTitle: 'Lakeview Gym', seoDescription: 'Gym hours and facilities',
    businessName: 'Lakeview', websiteUrl: 'https://example.invalid',
    socialShareImage: 'https://res.cloudinary.com/test/image/upload/v175/fitgym-pro/settings/social-share/photo.jpg',
    publicContactEmail: 'hello@example.invalid', publicPhone: '+15551234567',
    whatsappNumber: '+15551234568', socialMediaLinks: { instagram: 'https://www.instagram.com/lakeview/' }
  }
  const marketing = await api('GET', '/settings/marketing', 200)
  await api('PUT', '/settings', 401, null, data)
  await api('PUT', '/settings', 403, trainer.jwt, data)
  const saved = (await api('PUT', '/settings', 200, jwt, data)).settings
  assert.equal(saved.gymName, data.businessName)
  assert.equal(saved.phone, data.publicPhone)
  assert.equal(saved.email, data.publicContactEmail)
  const first = await fetch(base + '/settings?view=seo')
  const seo = (await first.json()).settings
  assert.equal(seo.socialShareImageSources.length, 4)
  assert.match(seo.socialShareImageSources[0].url, /f_auto,q_auto:good,c_limit,w_320/)
  delete seo.socialShareImageSources
  assert.deepEqual(seo, data)
  assert.deepEqual((await api('GET', '/settings?view=sitemap', 200)).urls, [{ loc: 'https://example.invalid/' }])
  assert.deepEqual(await api('GET', '/settings/marketing', 200), marketing)
  assert.match(first.headers.get('x-robots-tag'), /noindex/)
  assert.match(first.headers.get('vary'), /Authorization/i)
  assert.match(first.headers.get('vary'), /Cookie/i)
  const headers = { 'If-None-Match': first.headers.get('etag'), 'Cache-Control': 'max-age=0' }
  assert.ok(headers['If-None-Match'])
  assert.equal((await fetch(base + '/settings?view=seo', { headers })).status, 304)
  await api('PUT', '/settings', 200, jwt, { websiteUrl: 'https://other.example.org' })
  assert.deepEqual((await api('GET', '/settings?view=sitemap', 200)).urls, [])
  assert.equal((await fetch(base + '/settings?view=seo', { headers })).status, 200)
  for (const path of ['/settings', '/settings/marketing', '/plans', '/trainers/public', '/gallery',
    '/exercises/public', '/workouts/public', '/diet-plans/public']) {
    const res = await fetch(base + path)
    assert.equal(res.status, 200, path)
    assert.match(res.headers.get('cache-control'), /must-revalidate/, path)
    for (const auth of [{ Authorization: 'Bearer ' + jwt }, { Cookie: 'test=fixture' }]) {
      const response = await fetch(base + path, { headers: auth })
      assert.match(response.headers.get('cache-control'), /no-store/, path)
    }
  }
  for (const path of ['/auth/me','/payments','/attendance','/members','/assignments/me','/settings/payment']) {
    const res = await fetch(base + path)
    assert.equal(res.status, 401, path)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.match(res.headers.get('x-robots-tag'), /noindex/)
  }
})

test('unsafe SEO inputs are rejected and social uploads use the verified image path', async t => {
  const { jwt } = await fixtureAccount('shareimage', 'admin')
  for (const fields of [
    { seoTitle: '<script>' }, { seoDescription: 'x'.repeat(301) }, { whatsappNumber: 'fake' },
    { businessName: 'Conflict', gymName: 'Other' }, { publicContactEmail: 'invalid' },
    { websiteUrl: 'https://example.invalid/admin' }, { websiteUrl: 'http://example.org' },
    { websiteUrl: 'https://127.0.0.1' }, { websiteUrl: 'https://[::1]' },
    { socialShareImage: 'javascript:alert(1)' }, { socialShareImage: 'https://a:b@example.org/image.jpg' },
    { socialMediaLinks: { x: 'https://x.com.example.org/profile' } }, { socialMediaLinks: { email: 'test' } },
    { socialMediaLinks: null }, { socialMediaLinks: ['https://example.org/'] }
  ]) await api('PUT', '/settings', 400, jwt, fields)
  const { uploads } = await mockSplashMedia(t)
  const upload = async bytes => {
    const body = new FormData()
    body.set('socialShareImage', new Blob([bytes], { type: 'image/png' }), 'share.png')
    body.set('socialMediaLinks', JSON.stringify({ youtube: 'https://youtube.com/@lakeview' }))
    return fetch(base + '/settings', { method: 'PUT', body, headers: { Authorization: 'Bearer ' + jwt } })
  }
  assert.equal((await upload(Buffer.from('89504e470d0a1a0a', 'hex'))).status, 415)
  assert.equal(uploads.length, 0)
  const { default: sharp } = await import('sharp')
  const response = await upload(await sharp({ create: { width: 3, height: 3, channels: 3, background: 'white' } }).png().toBuffer())
  assert.equal(response.status, 200)
  assert.match(uploads[0], /^fitgym-pro\/settings\/social-share\//)
  const result = await response.json()
  assert.equal(result.settings.socialMediaLinks.youtube, 'https://youtube.com/@lakeview')
  assert.ok(!JSON.stringify(result).includes(uploads[0]))
  assert.equal((await api('GET', '/settings?view=seo', 200)).settings.socialShareImage, result.settings.socialShareImage)
})

test('public cards project approved content and omit management and heavy detail fields', async () => {
  const eligible = {
    approvalStatus: 'Approved', status: 'Published', ageSuitability: 'YouthAppropriate',
    reviewedBy: id(), reviewedAt: new Date(), publishedBy: id(), publishedAt: new Date(),
    image: 'https://res.cloudinary.com/test/image/upload/v123/test/image.webp',
    imagePublicId: 'private', createdBy: id()
  }
  await models.Exercise.collection.insertOne({ ...eligible, name: 'CardProbe', instructions: ['One'] })
  await models.DietPlan.collection.insertOne({ ...eligible, name: 'CardProbe', meals: [
    { name: 'Sample', ingredients: ['Example'], internal: 'private' }
  ] })
  for (const [path, field] of [['exercises', 'exercises'], ['diet-plans', 'dietPlans']]) {
    const url = '/' + path + '/public?view=summary&search=CardProbe'
    const first = await api('GET', url, 200)
    assert.equal(first.totalPages, 1)
    const item = first[field][0]
    assert.equal(item.imageSources.length, 4)
    assert.equal(item.instructions, undefined)
    if (item.meals) assert.deepEqual(item.meals, [{ name: 'Sample' }])
    for (const key of ['reviewedBy','publishedBy','imagePublicId','createdBy']) assert.equal(item[key], undefined)
    const page = await api('GET', url + '&page=2', 200)
    assert.equal(page.totalPages, 1)
    assert.deepEqual(page[field], [])
  }
  for (const path of ['/plans', '/gallery', '/trainers', '/trainers/public']) {
    await api('GET', path + '?page=0', 400)
    await api('GET', path + '?limit=1&limit=2', 400)
    const page = await api('GET', path + '?limit=1', 200)
    assert.equal(page.pagination.limit, 1)
    assert.equal(typeof page.pagination.hasMore, 'boolean')
  }
})

test('concurrent public reads share work and invalidation stops reuse of pending reads', async () => {
  const { readOnce, invalidateReads } = await import('../utils/publicDelivery.js')
  let calls = 0
  const load = async () => ++calls
  const first = readOnce('probe', load)
  const same = readOnce('probe', load)
  invalidateReads()
  const fresh = readOnce('probe', load)
  assert.deepEqual(await Promise.all([first, same, fresh]), [1, 1, 2])
  assert.equal(await readOnce('probe', load), 3)
})

test('public reads avoid writes and short first pages avoid a second query', async t => {
  const writes = t.mock.method(models.Settings, 'findOneAndUpdate', () => { throw Error('Unexpected settings write') })
  const counts = t.mock.method(models.Exercise, 'countDocuments', () => { throw Error('Unexpected count') })
  for (const path of ['/settings', '/settings?view=seo', '/settings?view=sitemap']) {
    await api('GET', path, 200)
  }
  const cards = await api('GET', '/exercises/public?search=CardUniqueEmptyFixture&limit=12', 200)
  assert.equal(cards.totalExercises, 0)
  assert.equal(writes.mock.callCount(), 0)
  assert.equal(counts.mock.callCount(), 0)
})

test('public Cloudinary variants only transform versioned images from the configured account', async () => {
  const { imageSources } = await import('../utils/publicDelivery.js')
  const prefix = 'https://res.cloudinary.com/test/image/upload/'
  for (const value of [null, '/image.jpg', prefix + 'logo.png', prefix + 'w_200/v22/photo.jpg',
    prefix + 'v22/photo.jpg?token=example', prefix + 's--signature--/v123/logo.jpg',
    'https://res.cloudinary.com/other/image/upload/v22/photo.jpg']) {
    assert.equal(imageSources(value), undefined)
  }
  const sources = imageSources(prefix + 'v22/photo.jpg')
  assert.deepEqual(sources.map(item => item.width), [320, 640, 960, 1440])
  for (const { width, url } of sources) {
    assert.equal(url, prefix + 'f_auto,q_auto:good,c_limit,w_' + width + '/v22/photo.jpg')
  }
})

const requestBase = '/membership-requests'
const policyPath = '/settings/membership-approval'
const confirmFunds = { paymentReceivedConfirmed: true }

async function applicant(label, age = 25) {
  const admin = await fixtureAccount(label + 'Admin', 'admin')
  const account = await fixtureAccount(label)
  const plan = await models.Plan.create({ name: label + ' plan', price: 100, duration: 30 })
  const body = { phone: '03000000000', age, plan: plan.id }
  const { member } = await api('POST', '/members/join', 201, account.jwt, body)
  const path = requestBase + '/' + member._id
  const verify = (status = 200) => api('PATCH', '/members/' + member._id + '/eligibility', status,
    admin.jwt, { ageCategory: 'Adult', eligibilityConfirmed: true })
  const pay = (status = 201) => api('POST', '/payments', status, account.jwt, { planId: plan.id, method: 'Cash' })
  const decide = (action, reason, status = 200) => api('PATCH', path, status, admin.jwt, { action, reason })
  return { admin, account, plan, body, member, path, verify, pay, decide }
}

test('manual approval is separate from payment and only one concurrent review can activate', async () => {
  const { account, admin, path, body, member, verify, pay, plan } = await applicant('newadult')
  const { settings } = await api('GET', policyPath, 200, admin.jwt)
  assert.equal(settings.mode, 'Manual')
  await api('GET', policyPath, 403, account.jwt)
  await api('PUT', policyPath, 400, admin.jwt, { ...settings, reminderHours: 7 })
  await api('PUT', policyPath, 400, admin.jwt, { ...settings, adminEmails: 'true' })
  assert.equal((await api('GET', '/settings', 200)).settings.membershipApproval, undefined)
  await api('POST', '/members/join', 409, account.jwt, body)
  await api('POST', '/members/join', 400, account.jwt, { ...body, status: 'Active' })
  const unverified = await fixtureAccount('notverified', 'member', { isVerified: false })
  await api('POST', '/members/join', 403, unverified.jwt, body)
  await api('PATCH', path, 403, account.jwt, { action: 'approve' })
  await pay(403)
  const list = await api('GET', requestBase + '?search=newadult&status=Eligibility&limit=1', 200, admin.jwt)
  assert.equal(list.summary.Eligibility, 1)
  assert.equal(list.items[0].plan.name, plan.name)
  await verify()
  await api('POST', '/payments', 400, account.jwt, { planId: plan.id, method: 'Cash', status: 'Paid' })
  assert.equal((await api('GET', path, 200, admin.jwt)).request.stage, 'Payment')
  const { payment } = await pay()
  await pay(409)
  await api('PATCH', '/payments/' + payment._id + '/approve', 400, admin.jwt, {})
  const paid = await api('PATCH', '/payments/' + payment._id + '/approve', 200, admin.jwt, confirmFunds)
  assert.equal(paid.activated, false)
  const me = await api('GET', '/auth/me', 200, account.jwt)
  assert.equal(me.membership.application.paymentStatus, 'Paid')
  assert.equal(me.membership.ageVerified, true)
  const own = (await api('GET', '/members/me/membership', 200, account.jwt)).member
  assert.equal(own.application.paymentStatus, 'Paid')
  assert.equal(own.eligibilityVerifiedBy, undefined)
  assert.equal(me.membership.canSubmitPayment, false)
  assert.equal(me.membershipStatus ?? me.user.membershipStatus, 'Pending')
  await pay(409)
  const approve = () => fetch(base + path, { method: 'PATCH',
    headers: { Authorization: 'Bearer ' + admin.jwt, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'approve' }) })
  const attempts = await Promise.all([approve(), approve()])
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409])
  const saved = await models.Member.findById(member._id).select('+application')
  assert.equal(saved.application.method, 'Manual')
  assert.equal(saved.expiry - saved.joining, 30 * 86400000)
  assert.equal(saved.joining.getTime(), saved.application.activatedAt.getTime())
  assert.equal(await models.MembershipEvent.countDocuments({ memberId: member._id, action: 'activated' }), 1)
  assert.equal(await models.Notification.countDocuments({ recipientId: account.record._id, message: /now active/ }), 1)
  assert.ok(await models.Notification.exists({ targetPage: 'membership-requests', recipientId: admin.record._id, referenceId: member._id }))
  assert.equal((await api('GET', '/auth/me', 200, account.jwt)).user.membershipStatus, 'Active')
})

test('automatic activation, confirmation, restrictions, payment retries and renewal', async () => {
  const { account, admin, path, verify, pay, plan, member } = await applicant('autoapp')
  const { settings } = await api('GET', policyPath, 200, admin.jwt)
  await api('PUT', policyPath, 200, admin.jwt, { ...settings, mode: 'Automatic', activationEmails: true })
  await verify()
  const first = await pay()
  assert.equal((await api('GET', path, 200, admin.jwt)).request.application.paymentStatus, 'Pending')
  await api('PATCH', '/payments/' + first.payment._id + '/reject', 200, admin.jwt, { reason: 'Payment not received' })
  assert.equal((await api('GET', path, 200, admin.jwt)).request.application.paymentStatus, 'Rejected')
  const { payment } = await pay()
  const confirm = status => api('PATCH', '/payments/' + payment._id + '/approve', status, admin.jwt, confirmFunds)
  await models.Plan.updateOne({ _id: plan._id }, { status: 'Inactive' })
  await confirm(409)
  await models.Plan.updateOne({ _id: plan._id }, { status: 'Active' })
  await models.User.updateOne({ _id: account.record._id }, { isActive: false })
  await confirm(409)
  await models.User.updateOne({ _id: account.record._id }, { isActive: true })
  assert.equal((await confirm(200)).activated, true)
  await confirm(409)
  assert.equal((await api('GET', path, 200, admin.jwt)).request.stage, 'Automatic')
  assert.equal(await models.MembershipMail.countDocuments({ memberId: member._id, state: 'Sent' }), 1)
  const active = await models.Member.findById(member._id)
  const { payment: renewal } = await pay()
  await api('PATCH', '/payments/' + renewal._id + '/approve', 200, admin.jwt, confirmFunds)
  assert.equal((await models.Member.findById(member._id)).expiry - active.expiry, 30 * 86400000)
  await api('PUT', policyPath, 200, admin.jwt, settings)
})

test('information hold, rejection, guardian restrictions and no approval by timeout', async () => {
  const { admin, account, decide, verify, path, pay } = await applicant('reviewhold')
  await verify()
  await decide('request-info', 'Please confirm the plan')
  await api('GET', '/settings/payment', 403, account.jwt)
  await api('PATCH', path, 409, admin.jwt, { action: 'approve', reviewedAt: null })
  await pay(409)
  await decide('reject', ' ', 400)
  await decide('reject', 'Verification failed')
  await decide('approve', '', 409)
  await pay(409)
  assert.equal((await api('GET', '/auth/me', 200, account.jwt)).membership.application.reason, 'Verification failed')
  assert.equal((await api('GET', path, 200, admin.jwt)).request.stage, 'Rejected')
  const minor = await applicant('youngapp', 14)
  await minor.verify(409)
  await api('PATCH', '/members/' + minor.member._id + '/eligibility', 409, admin.jwt, {
    ageCategory: 'Minor', guardianApprovalStatus: 'Approved', eligibilityConfirmed: true, guardianConsentConfirmed: true
  })
  await minor.pay(403)
  assert.equal((await minor.decide('approve')).activated, false)
  assert.equal((await api('GET', minor.path, 200, admin.jwt)).request.stage, 'Guardian')
})

test('cron authentication, overlapping runs, configured interval, expiry and resolved requests', async () => {
  const { admin, member, decide } = await applicant('dueapp')
  const { settings } = await api('GET', policyPath, 200, admin.jwt)
  await api('PUT', policyPath, 200, admin.jwt, { ...settings, reminderHours: 12 })
  const now = Date.now()
  await models.Member.updateOne({ _id: member._id }, { 'application.submittedAt': new Date(now - 13*3600000) })
  const { profile } = await fixtureMembership('expireapp')
  const secret = 'test-only-scheduler-value'
  process.env.CRON_SECRET = secret
  const cron = requestBase + '/reminders'
  await api('GET', cron, 403, admin.jwt)
  const run = () => api('GET', cron, 200, secret)
  await Promise.all([run(), run()])
  const count = (memberId, action) => models.MembershipEvent.countDocuments({ memberId, action })
  assert.equal(await count(member._id, 'overdue'), 1)
  assert.equal(await count(profile._id, 'expiring'), 1)
  assert.equal((await models.Member.findById(member._id)).status, 'Pending')
  const { runReminders } = await import('../services/membershipReminders.js')
  await runReminders(new Date(now + 11*3600000))
  assert.equal(await count(member._id, 'overdue'), 1)
  await runReminders(new Date(now + 13*3600000))
  assert.equal(await count(member._id, 'overdue'), 2)
  await decide('reject', 'Not eligible')
  await runReminders(new Date(now + 48*3600000))
  assert.equal(await count(member._id, 'overdue'), 2)
  assert.equal(await count(profile._id, 'expired'), 1)
  await api('PUT', policyPath, 200, admin.jwt, settings)
  delete process.env.CRON_SECRET
})

test('SMTP failures do not roll back activation or duplicate member notifications', async () => {
  const { admin, member, verify, pay } = await applicant('mailerror')
  const { settings } = await api('GET', policyPath, 200, admin.jwt)
  await api('PUT', policyPath, 200, admin.jwt, { ...settings, mode: 'Automatic', activationEmails: true })
  try {
    await verify()
    const { payment } = await pay()
    mailFailure = Object.assign(new Error('Fictional mailbox refused'), { responseCode: 550 })
    const url = '/payments/' + payment._id + '/approve'
    assert.equal((await api('PATCH', url, 200, admin.jwt, confirmFunds)).activated, true)
    await api('PATCH', url, 409, admin.jwt, confirmFunds)
    assert.equal(await models.MembershipMail.countDocuments({ memberId: member._id, state: 'Failed', attempts: 1 }), 1)
    assert.equal(await models.Notification.countDocuments({ referenceId: member._id, message: /now active/ }), 1)
  } finally {
    mailFailure = null
    await api('PUT', policyPath, 200, admin.jwt, settings)
  }
})

test('gym logo uploads accept standalone multipart files, verify pixels and preserve other settings', async t => {
  const { jwt } = await fixtureAccount('gymbrand', 'admin')
  const media = await mockSplashMedia(t)
  const { default: sharp } = await import('sharp')
  const before = (await api('GET', '/settings', 200)).settings
  const upload = (auth, bytes, type) => splashUpload(auth, bytes, type, {}, 'logo')
  const image = sharp({ create: { width: 64, height: 64, channels: 4, background: '#012345' } })
  const png = await image.clone().png().toBuffer()
  const visitor = await fixtureAccount('logovisitor')
  assert.equal((await upload(visitor.jwt, png, 'image/png')).status, 403)
  assert.equal((await upload(jwt, png.subarray(0, 24), 'image/png')).status, 415)
  assert.equal(media.uploads.length, 0)
  for (const format of ['jpeg', 'png', 'webp']) {
    const bytes = await image.clone().toFormat(format).toBuffer()
    const response = await upload(jwt, bytes, 'image/' + format)
    assert.equal(response.status, 200)
    assert.ok(media.uploads.at(-1).startsWith('fitgym-pro/settings/logos/'))
    const current = await api('GET', '/settings', 200)
    assert.equal(current.settings.logo, response.data.settings.logo)
    assert.match(current.settings.logo, /^https:\/\/example\.invalid\//)
    assert.equal(current.settings.gymName, before.gymName)
    assert.equal(current.settings.splashLogo, before.splashLogo)
    assert.equal(JSON.stringify(current).includes(media.uploads.at(-1)), false)
  }
})

test('appearance settings are admin-only writes with strict public palettes and safe partial updates', async () => {
  const { jwt } = await fixtureAccount('themeowner', 'admin')
  const other = await fixtureAccount('themeuser')
  const { appearanceDefaults } = await import('../utils/appearance.js')
  const get = async () => (await api('GET', '/settings', 200)).settings
  const before = await get()
  assert.equal(before.appearance.defaultMode, 'dark')
  const appearance = { ...appearanceDefaults, defaultMode: 'system', allowSwitch: false,
    dark: { ...appearanceDefaults.dark, primary: '#22CC66' } }
  await api('PUT', '/settings', 403, other.jwt, { appearance })
  for (const invalid of [null, {}, { ...appearance, defaultMode: 'red' }, { ...appearance, allowSwitch: 1 },
    { ...appearance, token: 'never public' }, { ...appearance, dark: { ...appearance.dark, card: 'url(file:bad)' } },
    { ...appearance, light: { ...appearance.light, extra: 'unexpected' } }]) {
    await api('PUT', '/settings', 400, jwt, { appearance: invalid })
  }
  await api('PUT', '/settings', 200, jwt, { appearance })
  const current = await get()
  assert.deepEqual(current.appearance, appearance)
  assert.equal(current.primaryColor, '#22CC66')
  assert.equal(current.logo, before.logo)
  await api('PUT', '/settings', 200, jwt, { primaryColor: '#114499' })
  assert.equal((await get()).appearance.dark.primary, '#114499')
  assert.equal((await get()).appearance.light.primary, appearance.light.primary)
  await api('PUT', '/settings', 200, jwt, { appearance: appearanceDefaults })
  assert.deepEqual((await get()).appearance, appearanceDefaults)
})

test('branding dry-run planner preserves customer branding and is idempotent', async () => {
  const { brandingPatch } = await import('../scripts/maneForgeBranding.js')
  const legacy = { gymName: 'MANEFORGE GYM', primaryColor: '#f97316', logo: '/custom.png', heroHeading: 'Custom text' }
  assert.deepEqual(brandingPatch({ ...legacy, gymName: 'Independent Fitness' }), {})
  assert.deepEqual(brandingPatch({ ...legacy, appearance: {} }), {})
  const updates = brandingPatch(legacy)
  assert.deepEqual(updates, { primaryColor: '#C6FF00' })
  assert.deepEqual(brandingPatch({ ...legacy, ...updates }), {})
})

test('ManeForge public settings translate the saved orange defaults without affecting other gyms or records', async () => {
  const { jwt } = await fixtureAccount('legacybrand', 'admin')
  const key = { key: 'gym-settings' }
  const legacy = { gymName: 'MANEFORGE GYM', primaryColor: '#f97316', splashLoadingColor: '#F97316',
    splashBackgroundColor: '#090b0e', chatbotPrimaryColor: '#f97316' }
  await models.Settings.updateOne(key, { $unset: { appearance: 1 } })
  await api('PUT', '/settings', 200, jwt, legacy)
  const now = (await api('GET', '/settings', 200)).settings
  for (const field of ['primaryColor', 'splashLoadingColor', 'chatbotPrimaryColor']) assert.equal(now[field], '#C6FF00')
  assert.equal(now.appearance.dark.primary, '#C6FF00')
  assert.equal(now.appearance.light.primary, '#4D7C0F')
  assert.equal((await models.Settings.findOne(key)).primaryColor, '#f97316')
  await api('PUT', '/settings', 200, jwt, { appearance: now.appearance })
  const saved = (await api('GET', '/settings', 200)).settings
  for (const field of ['primaryColor', 'splashLoadingColor', 'chatbotPrimaryColor']) assert.equal(saved[field], '#C6FF00')
  assert.equal(saved.splashBackgroundColor, '#0A0B08')
  assert.equal((await api('GET', '/chatbot/status', 200)).settings.primaryColor, '#C6FF00')
  await models.Settings.updateOne(key, { $unset: { appearance: 1 }, $set: legacy })
  await api('PUT', '/settings', 200, jwt, { gymName: 'Unrelated Fitness' })
  assert.equal((await api('GET', '/settings', 200)).settings.primaryColor, '#f97316')
})
