import { MATERIALS, MATERIAL_IDS, type Level } from "@/lib/options";

const PROPERTIES = MATERIALS.PLA.levels.map((level) => level.name);

export function MaterialGuide() {
  return (
    <section className="flex flex-col gap-6 desktop:gap-8">
      <h2 className="type-h2">Qué material elegir</h2>

      <table className="type-body hidden w-full text-left tablet:table">
        <thead className="type-label text-muted">
          <tr className="border-b border-line">
            <th className="pb-4 font-medium">Material</th>
            {PROPERTIES.map((name) => (
              <th key={name} className="w-33 pb-4 font-medium desktop:w-[194px]">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MATERIAL_IDS.map((id) => (
            <tr key={id} className="border-b border-line">
              <th scope="row" className="py-6 pr-6 font-normal">
                <div className="flex flex-col gap-1 desktop:flex-row desktop:items-center desktop:gap-6">
                  <span className="type-h5 desktop:w-25">{id}</span>
                  <span className="text-muted">{MATERIALS[id].use}</span>
                </div>
              </th>
              {MATERIALS[id].levels.map((level) => (
                <td key={level.name}>
                  <Bars level={level} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-col gap-6 tablet:hidden">
        {MATERIAL_IDS.map((id) => (
          <div key={id} className="flex flex-col gap-4 rounded-24 bg-surface p-6">
            <div className="flex flex-col gap-1">
              <h3 className="type-h5">{id}</h3>
              <p className="type-body text-muted">{MATERIALS[id].use}</p>
            </div>
            <dl className="type-body flex flex-col gap-2.5">
              {MATERIALS[id].levels.map((level) => (
                <div key={level.name} className="flex justify-between">
                  <dt>{level.name}</dt>
                  <dd className="w-30">
                    <Bars level={level} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}

function Bars({ level }: { level: Level }) {
  return (
    <span className="flex items-center gap-3 text-muted">
      <span aria-hidden className="flex gap-1">
        {[1, 2, 3].map((step) => (
          <span key={step} className={`h-1.5 w-4 rounded-full ${step <= level.value ? "bg-inverse-strong" : "bg-line"}`} />
        ))}
      </span>
      {level.label}
    </span>
  );
}
