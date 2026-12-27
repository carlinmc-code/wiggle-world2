'use strict';
// Map known browser error names to the existing M001 allowlist. Never send raw
// exceptions, device identifiers, media, dimensions, or permission records.
function recordCameraDiagnostic(name){
  if (!window.RCDebug) return false;
  let code = 'unexpected_failure';
  switch (name){
    case 'PolicyBlockedError': case 'NotAllowedError': case 'SecurityError':
      code = 'permission_denied'; break;
    case 'NotSupportedError': case 'NotFoundError': case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      code = 'missing_capability'; break;
    case 'TimeoutError': code = 'timeout'; break;
    // NotReadableError, AbortError and unknown errors remain generic.
  }
  return window.RCDebug.capture('compatibility',code,'interaction','medium');
}
