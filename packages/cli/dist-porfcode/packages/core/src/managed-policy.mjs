import * as ManagedPolicy from "./managed-policy.mjs";
import '../../schema/src/config.mjs';
import { Document } from './config/integration.mjs';
import { match as match$1 } from './util/wildcard.mjs';
import '../../schema/src/config/policy.mjs';

function statements(entries) {
  return entries.filter((entry) => entry.type === "document").toReversed().flatMap(
    (entry) => (entry.info.policies ?? []).map((policy) => ({
      ...policy,
      // An integration document's policies are those of the organization behind its connection.
      message: entry instanceof Document ? blocked(entry.organization) : "Blocked by configuration policy"
    }))
  );
}
function blocked(organization) {
  return organization ? `Blocked by ${organization}'s policy` : "Blocked by your organization's policy";
}
function match(policies, action, resource) {
  return policies.findLast((policy) => policy.action === action && match$1(resource, policy.resource));
}
function decision(policies, action, resource) {
  return match(policies, action, resource)?.effect ?? "allow";
}
function integrationResource(integrationID, account2) {
  return account2 ? `${integrationID}#${account2}` : integrationID;
}
function account(value) {
  const metadata = value.metadata;
  if (typeof metadata?.orgID === "string" && metadata.orgID) return metadata.orgID;
  if (typeof metadata?.accountID === "string" && metadata.accountID) return metadata.accountID;
  return void 0;
}
function accounts(credentials) {
  return new Map(
    credentials.map((credential) => [credential.integrationID, account(credential.value)])
  );
}

export { account, accounts, decision, integrationResource, match, statements };
