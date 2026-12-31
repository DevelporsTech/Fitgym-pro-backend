// Public library entries require both administrator review and publication evidence.
// Build fresh filters because callers may add independent search criteria.
export function reviewFilter() {
  return {
    approvalStatus: 'Approved',
    reviewedBy: { $type: 'objectId' },
    reviewedAt: { $type: 'date' }
  }
}

export function publishedResourceFilter() {
  return {
    ...reviewFilter(),
    status: 'Published',
    ageSuitability: 'YouthAppropriate',
    publishedBy: { $type: 'objectId' },
    publishedAt: { $type: 'date' }
  }
}

// A trainer can use an approved private draft they own. Published workouts
// always require public dependencies, including on the approved list.
export function reviewedExerciseFilter() {
  return {
    $or: [
      { ...reviewFilter(), status: 'Draft', ageSuitability: { $in: ['AdultsOnly', 'YouthAppropriate'] } },
      publishedResourceFilter()
    ]
  }
}

export function withSupervision(workout) {
  const advanced = workout.exercises?.some(item =>
    item.exercise?.difficulty === 'Advanced' || item.customExercise?.difficulty === 'Advanced'
  )
  return {
    ...workout,
    requiresSupervision: workout.requiresSupervision !== false ||
      workout.difficulty === 'Advanced' || workout.ageSuitability === 'YouthAppropriate' || Boolean(advanced)
  }
}

export const ageSuitabilities = [
  'AdultsOnly',
  'YouthAppropriate'
]

export function nonempty(value) {
  return (
    typeof value === 'string' &&
    Boolean(value.trim())
  )
}

export function isCompleteCustom(custom) {
  return Boolean(
    custom &&
    nonempty(custom.name) &&
    nonempty(custom.description) &&
    nonempty(custom.safetyTips) &&
    Array.isArray(custom.instructions) &&
    custom.instructions.length > 0 &&
    custom.instructions.every(nonempty)
  )
}

function isReviewedCustom(custom, workout) {
  return Boolean(
    isCompleteCustom(custom) &&
    custom.reviewed === true &&
    custom.reviewedBy &&
    custom.reviewedAt &&
    workout.reviewedBy &&
    String(custom.reviewedBy) ===
      String(workout.reviewedBy)
  )
}

export function isAvailableWorkout(
  workout,
  publicOnly = true
) {
  if (
    !workout ||
    workout.approvalStatus !== 'Approved' ||
    !workout.reviewedBy ||
    !workout.reviewedAt ||
    !ageSuitabilities.includes(workout.ageSuitability) ||
    !nonempty(workout.description) ||
    !nonempty(workout.warmUp) ||
    !nonempty(workout.coolDown) ||
    !nonempty(workout.safetyTips) ||
    !Array.isArray(workout.exercises) ||
    !workout.exercises.length
  ) {
    return false
  }
  if (publicOnly) {
    if (
      workout.status !== 'Published' ||
      workout.ageSuitability !== 'YouthAppropriate'
    ) {
      return false
    }
  } else if (
    !['Draft', 'Published'].includes(workout.status)
  ) {
    return false
  }
  return workout.exercises.every(item => {
    if (item.customExercise) {
      return (
        !item.exercise &&
        isReviewedCustom(
          item.customExercise,
          workout
        )
      )
    }
    const exercise = item.exercise
    if (
      !exercise ||
      exercise.approvalStatus !== 'Approved' ||
      !['Draft', 'Published'].includes(exercise.status) ||
      !ageSuitabilities.includes(exercise.ageSuitability)
    ) {
      return false
    }
    if (
      !exercise.updatedAt ||
      new Date(exercise.updatedAt) >
        new Date(workout.reviewedAt)
    ) {
      return false
    }
    if (
      workout.ageSuitability === 'YouthAppropriate' &&
      exercise.ageSuitability !== 'YouthAppropriate'
    ) {
      return false
    }
    if (
      (publicOnly || workout.status === 'Published') &&
      exercise.status !== 'Published'
    ) {
      return false
    }
    return true
  })
}
