/** Server modules available to the engine. A delivered website gets a list of only its own. */
import type { ServerModule } from "../contract";
import { appointmentRequests } from "./appointment-requests";
import { contentEditing } from "./content-editing";
import { customerAccounts } from "./customer-accounts";
import { enquiryManagement } from "./enquiry-management";
import { foodRequests } from "./food-requests";

export const serverModules: Record<string, ServerModule> = Object.fromEntries([customerAccounts, enquiryManagement, appointmentRequests, foodRequests, contentEditing].map((m) => [m.id, m]));
