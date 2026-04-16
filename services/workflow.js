// State machine for Request status transitions
// Returns true if transition is valid

const TRANSITIONS = {
  DRAFT:               ['PENDING_HOF'],
  PENDING_HOF:         ['PENDING_PROCUREMENT', 'REJECTED'],
  PENDING_PROCUREMENT: ['PENDING_PRINCIPAL', 'REJECTED'],
  PENDING_PRINCIPAL:   ['APPROVED', 'REJECTED'],
  APPROVED:            ['PURCHASING'],
  PURCHASING:          ['READY_FOR_PICKUP'],
  READY_FOR_PICKUP:    ['COLLECTED'],
  COLLECTED:           ['CLOSED'],
  REJECTED:            ['DRAFT'],   // allow re-draft after rejection
  CLOSED:              []
};

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

// Who is allowed to drive each transition?
const TRANSITION_ROLES = {
  PENDING_HOF:         'TEACHER',
  PENDING_PROCUREMENT: 'HOF',
  PENDING_PRINCIPAL:   'PROCUREMENT',
  APPROVED:            'CO_PRINCIPAL',
  REJECTED:            ['HOF', 'PROCUREMENT', 'CO_PRINCIPAL'],
  PURCHASING:          'PROCUREMENT',
  READY_FOR_PICKUP:    'PROCUREMENT',
  COLLECTED:           ['TEACHER', 'HOF', 'PROCUREMENT', 'CO_PRINCIPAL'],
  CLOSED:              ['PROCUREMENT', 'CO_PRINCIPAL'],
  DRAFT:               'TEACHER'
};

function canActorTransition(role, to) {
  const allowed = TRANSITION_ROLES[to];
  if (!allowed) return false;
  if (Array.isArray(allowed)) return allowed.includes(role);
  return allowed === role;
}

module.exports = { canTransition, canActorTransition, TRANSITIONS };
