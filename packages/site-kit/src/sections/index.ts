/**
 * Component registry. The export engine regenerates this file so that a delivered
 * website contains only the sections it actually uses.
 */
import type { SectionDef } from "../context";
import { section as about } from "./about";
import { section as admission } from "./admission";
import { section as appointment } from "./appointment";
import { section as batches } from "./batches";
import { section as booking } from "./booking";
import { section as catalogue } from "./catalogue";
import { section as consultation } from "./consultation";
import { section as contact } from "./contact";
import { section as cta } from "./cta";
import { section as customform } from "./customform";
import { section as eventenquiry } from "./eventenquiry";
import { section as faq } from "./faq";
import { section as foodrequest } from "./foodrequest";
import { section as gallery } from "./gallery";
import { section as hero } from "./hero";
import { section as highlights } from "./highlights";
import { section as menu } from "./menu";
import { section as pagehead } from "./pagehead";
import { section as plans } from "./plans";
import { section as products } from "./products";
import { section as properties } from "./properties";
import { section as reviews } from "./reviews";
import { section as ratelist } from "./ratelist";
import { section as serviceareas } from "./serviceareas";
import { section as servicerequest } from "./servicerequest";
import { section as leadform } from "./leadform";
import { section as legal } from "./legal";
import { section as services } from "./services";
import { section as steps } from "./steps";
import { section as team } from "./team";
import { section as testimonials } from "./testimonials";
import { section as timetable } from "./timetable";
import { section as travelrequest } from "./travelrequest";
import { section as works } from "./works";

export const registry: Record<string, SectionDef> = Object.fromEntries(
  [hero, pagehead, legal, customform, reviews, about, services, products, menu, highlights, steps, gallery, team, testimonials, faq, cta, contact, appointment, ratelist, plans, timetable, foodrequest, batches, admission, travelrequest, properties, catalogue, consultation, serviceareas, servicerequest, works, eventenquiry, booking, leadform].map((s) => [s.type, s]),
);
