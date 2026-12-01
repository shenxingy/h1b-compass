// Server component — NO "use client" — rendered as static HTML

import Link from "next/link";
import { RENT_FISCAL_YEAR, RENT_HELD_OVER_FISCAL_YEAR } from "@/lib/constants";
import {
  BUG_REPORT_MAILTO,
  FEATURE_REQUEST_MAILTO,
  FEEDBACK_EMAIL,
} from "@/lib/contact";

export function Footer() {
  return (
    <footer className="bg-gray-50 border-t border-gray-200 py-8 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div>
            <p className="font-semibold text-gray-900">H1B Compass</p>
            <p className="text-gray-500 mt-1">
              Free prevailing wage map covering 393 US metro areas and 846 occupations.
            </p>
          </div>

          {/* Links */}
          <div>
            <p className="font-semibold text-gray-700 mb-2">Resources</p>
            <ul className="space-y-1.5 text-gray-500">
              <li>
                <Link href="/guide" className="hover:text-gray-700 transition-colors">
                  Worksite Selection Guide
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-gray-700 transition-colors">
                  About & Methodology
                </Link>
              </li>
              <li>
                <a
                  href="https://github.com/shenxingy/h1b-compass"
                  className="hover:text-gray-700 transition-colors"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub (Source)
                </a>
              </li>
            </ul>
          </div>

          {/* Data */}
          <div>
            <p className="font-semibold text-gray-700 mb-2">Data Sources</p>
            <ul className="space-y-1.5 text-gray-500">
              <li>DOL OFLC Prevailing Wages (Jul 2026 — Jun 2027)</li>
              <li>BLS OEWS Wage Survey</li>
              <li>{`HUD FY${RENT_FISCAL_YEAR} Fair Market Rents (FY${RENT_HELD_OVER_FISCAL_YEAR} where still in effect)`}</li>
            </ul>
          </div>

          {/* Feedback */}
          <div>
            <p className="font-semibold text-gray-700 mb-2">Feedback</p>
            <p className="mb-2 text-gray-500">
              Found a problem or have an idea? Email us directly.
            </p>
            <ul className="space-y-1.5 text-gray-500">
              <li>
                <a
                  href={BUG_REPORT_MAILTO}
                  className="hover:text-gray-700 transition-colors"
                >
                  Report a bug
                </a>
              </li>
              <li>
                <a
                  href={FEATURE_REQUEST_MAILTO}
                  className="hover:text-gray-700 transition-colors"
                >
                  Request a feature
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${FEEDBACK_EMAIL}`}
                  className="break-words text-blue-600 transition-colors hover:text-blue-700 hover:underline"
                >
                  {FEEDBACK_EMAIL}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-gray-200 mt-6 pt-4 text-xs text-gray-400 flex flex-wrap gap-x-4 gap-y-1">
          <span>Last updated: December 2026</span>
          <span>Data period: July 2026 — June 2027</span>
          <span>
            This tool is for informational purposes only and does not constitute legal advice.
          </span>
        </div>
      </div>
    </footer>
  );
}
