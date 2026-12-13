import { MESH_ACCESS_TEXT as text } from "../../text/AdminText.jsx";

export function meshAccessError(error) {
  switch (error.code) {
    case "Untrusted request origin":
      return text.origin;
    case "sync_peer_unauthorized":
      return text.peer;
    case "sync_peer_not_configured":
      return text.untrusted;
    case "invalid_sync_peer_configuration":
      return text.configuration;
    case "mesh_partner_mismatch":
      return text.partner;
    case "Administrator access required":
      return text.admin;
    case "Authentication required":
      return text.login;
  }
  if (error.status === 401) return text.login;
  if (error.status === 403) return text.forbidden;
  return null;
}
