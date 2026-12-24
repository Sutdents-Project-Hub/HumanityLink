// Real flags from country-flag-icons (MIT). Only the countries this app plans for are imported, so only they are shipped.
import AUS from 'country-flag-icons/string/3x2/AU'
import BRA from 'country-flag-icons/string/3x2/BR'
import CAN from 'country-flag-icons/string/3x2/CA'
import CHL from 'country-flag-icons/string/3x2/CL'
import COL from 'country-flag-icons/string/3x2/CO'
import DEU from 'country-flag-icons/string/3x2/DE'
import ESP from 'country-flag-icons/string/3x2/ES'
import FRA from 'country-flag-icons/string/3x2/FR'
import GBR from 'country-flag-icons/string/3x2/GB'
import GHA from 'country-flag-icons/string/3x2/GH'
import IND from 'country-flag-icons/string/3x2/IN'
import JPN from 'country-flag-icons/string/3x2/JP'
import KEN from 'country-flag-icons/string/3x2/KE'
import KOR from 'country-flag-icons/string/3x2/KR'
import MEX from 'country-flag-icons/string/3x2/MX'
import MWI from 'country-flag-icons/string/3x2/MW'
import NLD from 'country-flag-icons/string/3x2/NL'
import NZL from 'country-flag-icons/string/3x2/NZ'
import PHL from 'country-flag-icons/string/3x2/PH'
import SGP from 'country-flag-icons/string/3x2/SG'
import TWN from 'country-flag-icons/string/3x2/TW'
import USA from 'country-flag-icons/string/3x2/US'
import ZAF from 'country-flag-icons/string/3x2/ZA'

const drawings = { AUS, BRA, CAN, CHL, COL, DEU, ESP, FRA, GBR, GHA, IND, JPN, KEN, KOR, MEX, MWI, NLD, NZL, PHL, SGP, TWN, USA, ZAF }

/** ISO 3166-1 alpha-3 code to a picture address that works in `<img>` and inside an SVG. */
export const flags: Record<string, string> = Object.fromEntries(
  Object.entries(drawings).map(([code, svg]) => [code, `data:image/svg+xml,${encodeURIComponent(svg)}`]))
