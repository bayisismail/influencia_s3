import { requirePageAccess } from "@/lib/auth";
import { btn, Card, field, Flash, PageTitle, type SP } from "@/components/admin/ui";
import { saveRegistrationForm } from "@/modules/content/actions";
import { getRegistrationFormConfig } from "@/modules/content/queries";
import { REGISTRATION_FORM_FIELDS } from "@/modules/registration/form-config";
import { CustomRegistrationQuestions } from "@/components/admin/CustomRegistrationQuestions";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("content.manage");
  const [sp, config] = await Promise.all([searchParams, getRegistrationFormConfig()]);
  const fields = new Map(config.fields.map((item) => [item.id, item]));
  return (
    <>
      <PageTitle>Reserve Your Seat</PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="mb-4 text-sm text-charcoal/70">
        Edit the public registration copy, built-in fields, and custom questions. Name, email, mobile, and privacy consent stay required. Participant category is not asked; new registrations are saved as General public.
      </p>
      <Card>
        <form action={saveRegistrationForm} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">Form heading<input name="title" defaultValue={config.title} maxLength={100} required className={`${field} mt-1`} /></label>
            <label className="text-sm">Submit button text<input name="submitLabel" defaultValue={config.submitLabel} maxLength={50} required className={`${field} mt-1`} /></label>
            <label className="text-sm sm:col-span-2">Instructions<textarea name="description" defaultValue={config.description} maxLength={1200} minLength={10} rows={4} required className={`${field} mt-1`} /></label>
          </div>
          <div>
            <h2 className="font-serif text-xl">Fields</h2>
            <p className="mb-3 text-xs text-charcoal/60">Use each position from 1–{REGISTRATION_FORM_FIELDS.length} once. Required fields must be visible.</p>
            <div className="space-y-3">
              {REGISTRATION_FORM_FIELDS.map((definition, index) => {
                const item = fields.get(definition.id)!;
                return (
                  <fieldset key={item.id} className="grid gap-3 rounded-xl border border-charcoal/10 p-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1fr)_5rem_auto_auto]">
                    <legend className="sr-only">{definition.label}</legend>
                    <label className="text-sm">Label<input name={`label_${index}`} defaultValue={item.label} maxLength={80} required className={`${field} mt-1`} /></label>
                    <label className="text-sm">Hint<input name={`hint_${index}`} defaultValue={item.hint} maxLength={180} className={`${field} mt-1`} /></label>
                    <label className="text-sm">Position<input name={`order_${index}`} type="number" min={1} max={REGISTRATION_FORM_FIELDS.length} defaultValue={item.order} required className={`${field} mt-1`} /></label>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={`visible_${index}`} defaultChecked={item.visible} disabled={definition.locked} /> Visible</label>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={`required_${index}`} defaultChecked={item.required} disabled={definition.locked} /> Required</label>
                  </fieldset>
                );
              })}
            </div>
          </div>
          <CustomRegistrationQuestions initialFields={config.customFields} />
          <button className={btn}>Save registration form</button>
        </form>
      </Card>
    </>
  );
}
