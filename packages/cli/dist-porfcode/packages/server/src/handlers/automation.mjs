import { Service, DisabledError } from '../../../core/src/automation.mjs';
import { Unattended } from '../../../core/src/permission.mjs';
import { InvalidRequestError, ForbiddenError, AutomationNotFoundError } from '../../../protocol/src/errors.mjs';
import { missingSession } from './session-error.mjs';
import { gen, as, map, catchTags, fail, provideService } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const makeAutomation = gen(function* () {
  const automations = yield* Service;
  return {
    create: (payload) => (
      // Stateless HTTP callers have no guaranteed UI listener to answer an interactive ask, so settle asks unattended.
      automations.create(payload).pipe(
        provideService(Unattended, []),
        map((data) => ({ data })),
        catchTags({
          "Automation.InvalidError": (error) => fail(new InvalidRequestError({ message: error.message, kind: "automation" })),
          "Automation.DisabledError": () => fail(disabled()),
          "Permission.BlockedError": (error) => fail(new ForbiddenError({ message: error.message })),
          "Permission.CorrectedError": (error) => fail(new ForbiddenError({ message: error.feedback })),
          "Session.NotFoundError": (error) => fail(missingSession(error))
        })
      )
    ),
    list: (query) => automations.list(query).pipe(
      map((data) => ({ data })),
      catchTags({
        "Automation.InvalidError": (error) => fail(new InvalidRequestError({ message: error.message, kind: "automation" })),
        "Automation.DisabledError": () => fail(disabled()),
        "Session.NotFoundError": (error) => fail(missingSession(error))
      })
    ),
    get: (id) => managed(automations.get(id).pipe(map((data) => ({ data })))),
    pause: (id) => managed(automations.pause(id).pipe(map((data) => ({ data })))),
    resume: (id) => managed(automations.resume(id).pipe(map((data) => ({ data })))),
    remove: (id) => managed(automations.remove(id).pipe(as(NoContent.make())))
  };
});
function managed(effect) {
  return effect.pipe(
    catchTags({
      "Automation.NotFoundError": (error) => fail(missingAutomation(error)),
      "Automation.DisabledError": () => fail(disabled())
    })
  );
}
function missingAutomation(error) {
  return new AutomationNotFoundError({
    automationID: error.automationID,
    message: `Automation not found: ${error.automationID}`
  });
}
function disabled() {
  return new ForbiddenError({ message: new DisabledError().message });
}

export { makeAutomation };
