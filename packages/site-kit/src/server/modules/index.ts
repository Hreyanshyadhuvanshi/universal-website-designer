/** Server modules available to the engine. A delivered website gets a list of only its own. */
import type { ServerModule } from "../contract";
import { admissionEnquiries } from "./admission-enquiries";
import { appointmentRequests } from "./appointment-requests";
import { contentEditing } from "./content-editing";
import { customerAccounts } from "./customer-accounts";
import { enquiryManagement } from "./enquiry-management";
import { foodRequests } from "./food-requests";
import { siteVisits } from "./site-visits";
import { travelRequests } from "./travel-requests";

export const serverModules: Record<string, ServerModule> = Object.fromEntries([customerAccounts, enquiryManagement, appointmentRequests, foodRequests, admissionEnquiries, travelRequests, siteVisits, contentEditing].map((m) => [m.id, m]));
