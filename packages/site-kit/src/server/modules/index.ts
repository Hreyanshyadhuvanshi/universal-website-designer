/** Server modules available to the engine. A delivered website gets a list of only its own. */
import type { ServerModule } from "../contract";
import { appointmentBooking } from "./appointment-booking";
import { admissionEnquiries } from "./admission-enquiries";
import { appointmentRequests } from "./appointment-requests";
import { classSeats } from "./class-seats";
import { consultationRequests } from "./consultation-requests";
import { contentEditing } from "./content-editing";
import { customerAccounts } from "./customer-accounts";
import { enquiryManagement } from "./enquiry-management";
import { eventEnquiries } from "./event-enquiries";
import { foodRequests } from "./food-requests";
import { notifications } from "./notifications";
import { payments } from "./payments";
import { productEnquiries } from "./product-enquiries";
import { serviceRequests } from "./service-requests";
import { siteVisits } from "./site-visits";
import { travelRequests } from "./travel-requests";
import { tableBookings } from "./table-bookings";
import { roomBookings } from "./room-bookings";
import { onlineStore } from "./online-store";
import { invoicing } from "./invoicing";
import { customForms } from "./custom-forms";
import { membership } from "./membership";
import { quotations } from "./quotations";
import { reviews } from "./reviews";
import { projectEnquiries } from "./project-enquiries";

export const serverModules: Record<string, ServerModule> = Object.fromEntries([customerAccounts, reviews, membership, quotations, enquiryManagement, appointmentRequests, foodRequests, admissionEnquiries, travelRequests, siteVisits, productEnquiries, consultationRequests, serviceRequests, eventEnquiries, notifications, payments, appointmentBooking, classSeats, tableBookings, roomBookings, onlineStore, invoicing, customForms, projectEnquiries, contentEditing].map((m) => [m.id, m]));
