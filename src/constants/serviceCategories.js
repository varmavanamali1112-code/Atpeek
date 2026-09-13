// Single source of truth for service categories - used by the Home/Explore
// Services tab, the Post Request form, and provider discovery.
// This must exactly match SERVICES_CATEGORY_LABELS in Atpeek Hub (app.js) -
// both the keys (what's actually stored and matched against in Postgres,
// via provider onboarding and customer requests) and the labels (what
// customers and providers actually see). Previously this list only had 7
// of the real 21 categories, and used different label text even for the
// ones that did overlap - meaning a provider onboarded through Hub for
// any of the other 14 categories, or even a mismatched label on a
// "shared" one, would have been invisible to every customer request,
// since matching in Postgres is an exact string check, not fuzzy.
export const SERVICE_CATEGORIES = [
  { key: 'home_repair', label: 'Home Repair & Maintenance' },
  { key: 'beauty_grooming', label: 'Beauty & Grooming' },
  { key: 'tailoring', label: 'Tailoring & Alterations' },
  { key: 'cleaning', label: 'Cleaning Services' },
  { key: 'tutoring', label: 'Tutoring & Education' },
  { key: 'fitness_wellness', label: 'Fitness & Wellness' },
  { key: 'photography', label: 'Photography & Videography' },
  { key: 'events_catering', label: 'Event Planning & Catering' },
  { key: 'automobile', label: 'Automobile Services' },
  { key: 'it_mobile_repair', label: 'IT & Mobile Repair' },
  { key: 'legal_financial', label: 'Legal & Financial Consulting' },
  { key: 'home_medical_care', label: 'Health & Home Medical Care' },
  { key: 'interior_design', label: 'Interior Design & Decoration' },
  { key: 'security', label: 'Security Services' },
  { key: 'construction', label: 'Construction Services' },
  { key: 'painting', label: 'Painting Services' },
  { key: 'aluminium_fabrication', label: 'Aluminium & Fabrication Works' },
  { key: 'spiritual', label: 'Spiritual & Pooja Services' },
  { key: 'private_driver', label: 'Private Driver Services' },
  { key: 'parcel_courier', label: 'Local Parcel & Courier Service' },
  { key: 'helper', label: 'Helper Services' },
];
