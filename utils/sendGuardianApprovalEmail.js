import sendEmail from './sendEmail.js'


// Escape HTML Content

function escapeHtml(value) {

  const characters = {

    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'

  }

  return String(value ?? '').replace(

    /[&<>"']/g,

    character => characters[character]

  )

}


// The frontend reads the approval fragment at its root. Never infer a
// destination from request headers or pick one of several allowed origins.
export function guardianApprovalUrl() {
  const explicit = process.env.GUARDIAN_APPROVAL_URL?.trim()
  if (!explicit) {
    const origins = new Set((process.env.FRONTEND_URL || '').split(',')
      .map(value => value.trim().replace(/\/+$/, '')).filter(Boolean))
    if (origins.size !== 1) return null

    const [origin] = origins
    const url = URL.parse(origin)
    return url?.protocol === 'https:' && url.origin === origin ? url : null
  }

  const url = URL.parse(explicit)
  if (!url || url.username || url.password || url.hash) return null
  const localDevelopment = process.env.NODE_ENV !== 'production' &&
    process.env.VERCEL !== '1' && url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname)
  return url.protocol === 'https:' || localDevelopment ? url : null
}

function createApprovalLink(token) {

  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {

    throw new Error('Invalid approval token')

  }

  const url = guardianApprovalUrl()
  if (!url) throw new Error('Guardian approval URL unavailable')

  url.hash = new URLSearchParams({

    action: 'guardian-approval',

    token

  }).toString()

  return url.toString()

}


// Send Guardian Approval Email

async function sendGuardianApprovalEmail({

  guardianName,

  guardianEmail,

  gymName = 'ManeForge Gym',

  token

}) {

  // Validate Guardian Email

  if (
    typeof guardianEmail !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      guardianEmail
    )
  ) {

    throw new Error('Invalid guardian email')

  }


  // Generate Approval Link

  const approvalLink =
    createApprovalLink(token)


  // Escape Email Content

  const safeGymName =
    escapeHtml(gymName)

  const safeGuardianName =
    escapeHtml(guardianName)

  const safeApprovalLink =
    escapeHtml(approvalLink)


  // Email Template

  const html = `

    <div style="
      background:#0A0B08;
      padding:40px 20px;
      font-family:Arial,sans-serif;
      color:#ffffff;
    ">

      <div style="
        max-width:520px;
        margin:auto;
        background:#181A13;
        border:1px solid #333333;
        border-radius:16px;
        padding:30px;
      ">

        <h1 style="
          color:#C6FF00;
          text-align:center;
          margin-bottom:10px;
        ">

          ${safeGymName}

        </h1>


        <h2 style="
          text-align:center;
          color:#ffffff;
        ">

          Membership Approval Request

        </h2>


        <p style="color:#cccccc;">

          Dear ${safeGuardianName},

        </p>


        <p style="
          color:#B4B8AA;
          line-height:1.8;
        ">

          A gym membership request has listed you
          as the parent or legal guardian.

          Please review the request and confirm
          whether you approve or decline enrollment.

        </p>


        <div style="
          background:#0A0B08;
          border:1px solid #333333;
          border-radius:12px;
          padding:20px;
          margin:25px 0;
        ">

          <h3 style="color:#C6FF00;">

            Guardian Permission

          </h3>

          <p style="
            color:#B4B8AA;
            line-height:1.7;
            margin-bottom:0;
          ">

            Open the secure link below to review
            the membership request.

            Your response will be recorded after
            the required identity checks.

          </p>

        </div>


        <div style="
          text-align:center;
          margin:30px 0;
        ">

          <a
            href="${safeApprovalLink}"
            style="
              display:inline-block;
              background:#C6FF00;
              color:#0A0B08;
              text-decoration:none;
              padding:15px 28px;
              border-radius:10px;
              font-weight:bold;
            "
          >

            Review Membership Request

          </a>

        </div>


        <p style="
          color:#B4B8AA;
          font-size:13px;
          line-height:1.7;
        ">

          This is a private, time-limited link.

          Do not share this link with anyone.

          Opening the link alone does not approve
          the membership.

          No payment is requested through this email.

        </p>


        <p style="
          color:#B4B8AA;
          font-size:13px;
        ">

          If you do not recognize this request,
          please ignore this email or contact the gym.

        </p>


        <hr style="
          border:none;
          border-top:1px solid #333333;
          margin:25px 0;
        ">


        <p style="
          color:#777777;
          text-align:center;
          font-size:12px;
        ">

          Powered by ManeForge Gym

        </p>

      </div>

    </div>

  `


  // Send Email

  return await sendEmail(

    guardianEmail.trim().toLowerCase(),

    'ManeForge Gym - Guardian Approval Request',

    html

  )

}

export default sendGuardianApprovalEmail
