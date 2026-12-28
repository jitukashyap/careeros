import { defaultInterest } from "./jobs";
export const defaultSearch = {
  roles: "",
  city: "",
  skills: defaultInterest,
  source: "",
  years: 3,
  hideStretch: false,
  hideTracked: true,
};
export type Search = typeof defaultSearch;
