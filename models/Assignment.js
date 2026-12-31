import mongoose from 'mongoose'

// ========================================
// ASSIGNMENT TYPES
// ========================================

const assignmentTypes = [

  'Exercise',

  'Workout',

  'DietPlan'

]

// ========================================
// ASSIGNMENT STATUSES
// ========================================

const assignmentStatuses = [

  'Pending',

  'In Progress',

  'Completed',

  'Cancelled'

]

// ========================================
// ASSIGNMENT SCHEMA
// ========================================

const assignmentSchema = new mongoose.Schema({

  // ========================================
  // TRAINER REFERENCE
  // ========================================

  trainerId: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'Trainer',

    required: true,

    immutable: true

  },

  // ========================================
  // MEMBER REFERENCE
  // ========================================

  memberId: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'Member',

    required: true,

    immutable: true

  },

  // ========================================
  // ASSIGNMENT TYPE
  // ========================================

  assignmentType: {

    type: String,

    enum: assignmentTypes,

    required: true,

    immutable: true

  },

  // ========================================
  // ASSIGNED RESOURCE
  // ========================================

  // Dynamic reference to Exercise,
  // Workout or DietPlan.

  resourceId: {

    type: mongoose.Schema.Types.ObjectId,

    refPath: 'assignmentType',

    required: true,

    immutable: true

  },

  // ========================================
  // ASSIGNMENT TITLE
  // ========================================

  title: {

    type: String,

    required: true,

    trim: true,

    minlength: 2,

    maxlength: 150

  },

  // ========================================
  // ASSIGNMENT DESCRIPTION
  // ========================================

  description: {

    type: String,

    trim: true,

    default: '',

    maxlength: 2000

  },

  // ========================================
  // ASSIGNMENT INSTRUCTIONS
  // ========================================

  instructions: {

    type: String,

    trim: true,

    default: '',

    maxlength: 2000

  },

  // ========================================
  // ASSIGNMENT CREATED DATE
  // ========================================

  assignedAt: {

    type: Date,

    default: Date.now,

    required: true,

    immutable: true

  },

  // ========================================
  // ASSIGNMENT START DATE
  // ========================================

  startDate: {

    type: Date,

    default: Date.now,

    required: true

  },

  // ========================================
  // ASSIGNMENT DUE DATE
  // ========================================

  dueDate: {

    type: Date,

    default: null

  },

  // ========================================
  // ASSIGNMENT STATUS
  // ========================================

  status: {

    type: String,

    enum: assignmentStatuses,

    required: true,

    default: 'Pending'

  },

  // ========================================
  // ASSIGNMENT STARTED TIME
  // ========================================

  startedAt: {

    type: Date,

    default: null

  },

  // ========================================
  // ASSIGNMENT COMPLETION TIME
  // ========================================

  completedAt: {

    type: Date,

    default: null

  },

  // ========================================
  // MEMBER FEEDBACK
  // ========================================

  memberFeedback: {

    type: String,

    trim: true,

    default: '',

    maxlength: 1000

  },

  // ========================================
  // MEMBER FEEDBACK DATE
  // ========================================

  feedbackAt: {

    type: Date,

    default: null

  },

  // ========================================
  // TRAINER FEEDBACK
  // ========================================

  trainerFeedback: {

    type: String,

    trim: true,

    default: '',

    maxlength: 1000

  },

  // ========================================
  // TRAINER FEEDBACK DATE
  // ========================================

  trainerFeedbackAt: {

    type: Date,

    default: null

  },

  // ========================================
  // ASSIGNED BY USER
  // ADMIN OR TRAINER
  // ========================================

  assignedBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    required: true,

    immutable: true

  },

  // ========================================
  // LAST UPDATED BY
  // ========================================

  updatedBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    default: null

  },

  // ========================================
  // CANCELLATION DATE
  // ========================================

  cancelledAt: {

    type: Date,

    default: null

  },

  // ========================================
  // CANCELLED BY USER
  // ========================================

  cancelledBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    default: null

  },

  // ========================================
  // CANCELLATION REASON
  // ========================================

  cancellationReason: {

    type: String,

    trim: true,

    default: '',

    maxlength: 500

  }

}, {

  // Automatically manage createdAt and updatedAt

  timestamps: true,

  // Prevent conflicting document saves

  optimisticConcurrency: true,

  // Return calculated virtual fields

  toJSON: {

    virtuals: true,

    transform(doc, ret) {

      delete ret.__v

      return ret

    }

  },

  toObject: {

    virtuals: true

  }

})

// ========================================
// ASSIGNMENT VALIDATION
// ========================================

assignmentSchema.pre('validate', function () {

  const now = new Date()

  // ========================================
  // NEW ASSIGNMENT VALIDATION
  // ========================================

  if (

    this.isNew &&

    this.status !== 'Pending'

  ) {

    this.invalidate(

      'status',

      'New assignments must start with Pending status'

    )

  }

  // ========================================
  // DUE DATE VALIDATION
  // ========================================

  if (

    this.dueDate &&

    this.startDate &&

    this.dueDate < this.startDate

  ) {

    this.invalidate(

      'dueDate',

      'Due date cannot be before start date'

    )

  }

  // ========================================
  // PENDING ASSIGNMENT
  // ========================================

  if (this.status === 'Pending') {

    this.startedAt = null

    this.completedAt = null

  }

  // ========================================
  // IN PROGRESS ASSIGNMENT
  // ========================================

  if (this.status === 'In Progress') {

    if (

      this.startDate &&

      this.startDate > now

    ) {

      this.invalidate(

        'status',

        'Assignment cannot start before its scheduled start date'

      )

    }

    if (

      !this.startedAt &&

      this.isModified('status')

    ) {

      this.startedAt = now

    }

    this.completedAt = null

  }

  // ========================================
  // ACTUAL START TIME VALIDATION
  // ========================================

  if (this.startedAt) {

    if (

      this.startDate &&

      this.startedAt < this.startDate

    ) {

      this.invalidate(

        'startedAt',

        'Actual start time cannot be before scheduled start date'

      )

    }

    if (this.startedAt > now) {

      this.invalidate(

        'startedAt',

        'Actual start time cannot be in the future'

      )

    }

  }

  // ========================================
  // COMPLETED ASSIGNMENT
  // ========================================

  if (this.status === 'Completed') {

    // Automatically record completion date

    if (!this.completedAt) {

      this.completedAt = now

    }

    // Completion cannot be before start date

    if (

      this.startDate &&

      this.completedAt < this.startDate

    ) {

      this.invalidate(

        'completedAt',

        'Completion date cannot be before start date'

      )

    }

    // Completion cannot be before actual start time

    if (

      this.startedAt &&

      this.completedAt < this.startedAt

    ) {

      this.invalidate(

        'completedAt',

        'Completion date cannot be before actual start time'

      )

    }

    // Completion cannot be in the future

    if (this.completedAt > now) {

      this.invalidate(

        'completedAt',

        'Completion date cannot be in the future'

      )

    }

  } else {

    this.completedAt = null

  }

  // ========================================
  // CANCELLED ASSIGNMENT
  // ========================================

  if (this.status === 'Cancelled') {

    // Automatically record cancellation date

    if (!this.cancelledAt) {

      this.cancelledAt = now

    }

    // Require cancellation user

    if (!this.cancelledBy) {

      this.invalidate(

        'cancelledBy',

        'Cancellation user is required'

      )

    }

    // Require cancellation reason

    if (!this.cancellationReason?.trim()) {

      this.invalidate(

        'cancellationReason',

        'Cancellation reason is required'

      )

    }

    // Validate cancellation date

    if (

      this.assignedAt &&

      this.cancelledAt < this.assignedAt

    ) {

      this.invalidate(

        'cancelledAt',

        'Cancellation cannot occur before assignment creation'

      )

    }

    if (this.cancelledAt > now) {

      this.invalidate(

        'cancelledAt',

        'Cancellation date cannot be in the future'

      )

    }

    this.completedAt = null

  } else {

    // Clear cancellation information

    this.cancelledAt = null

    this.cancelledBy = null

    this.cancellationReason = ''

  }

  // ========================================
  // MEMBER FEEDBACK TRACKING
  // ========================================

  if (this.isModified('memberFeedback')) {

    if (this.memberFeedback?.trim()) {

      this.feedbackAt = now

    } else {

      this.feedbackAt = null

    }

  }

  // ========================================
  // TRAINER FEEDBACK TRACKING
  // ========================================

  if (this.isModified('trainerFeedback')) {

    if (this.trainerFeedback?.trim()) {

      this.trainerFeedbackAt = now

    } else {

      this.trainerFeedbackAt = null

    }

  }

})

// ========================================
// VIRTUAL FIELD
// CHECK OVERDUE ASSIGNMENT
// ========================================

assignmentSchema

  .virtual('isOverdue')

  .get(function () {

    if (

      !this.dueDate ||

      this.status === 'Completed' ||

      this.status === 'Cancelled'

    ) {

      return false

    }

    return this.dueDate.getTime() < Date.now()

  })

// ========================================
// VIRTUAL FIELD
// CHECK COMPLETED ASSIGNMENT
// ========================================

assignmentSchema

  .virtual('isCompleted')

  .get(function () {

    return this.status === 'Completed'

  })

// ========================================
// VIRTUAL FIELD
// CHECK CANCELLED ASSIGNMENT
// ========================================

assignmentSchema

  .virtual('isCancelled')

  .get(function () {

    return this.status === 'Cancelled'

  })

// ========================================
// VIRTUAL FIELD
// CHECK ACTIVE ASSIGNMENT
// ========================================

assignmentSchema

  .virtual('isActive')

  .get(function () {

    return [

      'Pending',

      'In Progress'

    ].includes(this.status)

  })

// ========================================
// VIRTUAL FIELD
// CHECK UPCOMING ASSIGNMENT
// ========================================

assignmentSchema

  .virtual('isUpcoming')

  .get(function () {

    if (

      this.status !== 'Pending' ||

      !this.startDate

    ) {

      return false

    }

    return this.startDate.getTime() > Date.now()

  })

// ========================================
// VIRTUAL FIELD
// CHECK MEMBER FEEDBACK
// ========================================

assignmentSchema

  .virtual('hasMemberFeedback')

  .get(function () {

    return Boolean(

      this.memberFeedback?.trim()

    )

  })

// ========================================
// VIRTUAL FIELD
// CHECK TRAINER FEEDBACK
// ========================================

assignmentSchema

  .virtual('hasTrainerFeedback')

  .get(function () {

    return Boolean(

      this.trainerFeedback?.trim()

    )

  })

// ========================================
// DATABASE INDEXES
// ========================================

// Member assignment history

assignmentSchema.index({

  memberId: 1,

  assignedAt: -1

})

// Trainer assignment history

assignmentSchema.index({

  trainerId: 1,

  assignedAt: -1

})

// Filter member assignments by status

assignmentSchema.index({

  memberId: 1,

  status: 1

})

// Filter trainer assignments by status

assignmentSchema.index({

  trainerId: 1,

  status: 1

})

// Filter assignments by resource type and ID

assignmentSchema.index({

  assignmentType: 1,

  resourceId: 1

})

// Find upcoming and overdue assignments

assignmentSchema.index({

  status: 1,

  dueDate: 1

})

// Trainer assignments for a specific member

assignmentSchema.index({

  trainerId: 1,

  memberId: 1,

  assignedAt: -1

})

// Member assignment history by resource type

assignmentSchema.index({

  memberId: 1,

  assignmentType: 1,

  assignedAt: -1

})

// ========================================
// CREATE ASSIGNMENT MODEL
// ========================================

const Assignment =

  mongoose.models.Assignment ||

  mongoose.model(

    'Assignment',

    assignmentSchema

  )

// ========================================
// EXPORT MODEL
// ========================================

export default Assignment