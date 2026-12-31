import { internationalDigits } from "@/lib/phone";

/** A phone number staff can tap to call, plus a WhatsApp link when the country code is known. */
export function PhoneLinks({ phone, country = "ZM" }: { phone: string; country?: string | null }) {
  const intl = internationalDigits(phone, country);
  return (
    <span className="whitespace-nowrap">
      <a className="text-forest underline" href={`tel:${intl ? `+${intl}` : phone.replace(/[^\d+]/g, "")}`}>
        {phone}
      </a>
      {intl && (
        <>
          {" · "}
          <a className="text-forest underline" href={`https://wa.me/${intl}`} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
        </>
      )}
    </span>
  );
}
