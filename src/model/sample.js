// An invented family, so visitors can try the site without anyone's real data.
import { applyOp, emptyTree } from "./ops.js";

const P = (id, name, gender, dob, place, bio) => ({ id, name, gender, ...(dob && { born: dob }), ...(place && { place }), ...(bio && { bio }) });
const couple = (a, b, kids) => [{ a, b, t: "spouse" }, ...kids.flatMap((k) => [{ a, b: k, t: "parent" }, { a: b, b: k, t: "parent" }])];

export function sampleTree() {
  let t = emptyTree("demo", "Sharma Parivar (namoona)");
  t.admins = [{ name: "Namoona", owner: true }];
  t = applyOp(t, { type: "batch", people: [
    P("d1", "Raghunath Sharma", "M", "1942-03-12", "Jaipur", "Retired teacher"), P("d2", "Savitri Sharma", "F", "1947-08-02", "Jaipur"),
    P("d3", "Dinesh Sharma", "M", "1968-11-20", "Jaipur", "Kapde ki dukaan"), P("d4", "Meena Sharma", "F", "1972-01-15", "Jaipur"),
    P("d5", "Sunita Verma", "F", "1971-06-09", "Indore", "Doctor"), P("d6", "Anil Verma", "M", "1967-04-28", "Indore"),
    P("d7", "Mahesh Sharma", "M", "1975-09-30", "Pune", "Engineer"), P("d8", "Kavita Sharma", "F", "1979-12-05", "Pune"),
    P("d9", "Arjun Sharma", "M", "1996-05-18", "Delhi", "Photographer"), P("d10", "Neha Sharma", "F", "1998-10-07", "Delhi"),
    P("d11", "Pooja Sharma", "F", "2001-02-22", "Jaipur", "College mein"), P("d12", "Rohan Verma", "M", "1999-07-14", "Indore"),
    P("d13", "Kabir Sharma", "M", "2008-08-19", "Pune"), P("d14", "Tara Sharma", "F", "2023-04-03", "Delhi"),
  ], rels: couple("d1", "d2", ["d3", "d5", "d7"]).concat(couple("d3", "d4", ["d9", "d11"])) });
  t = applyOp(t, { type: "addStory", id: "d1", text: "Dadaji har Diwali par khud apne haath se kandeel banate the. Laal kaagaz bachta tha to usse hum patang bana lete the.", by: "Arjun" });
  t = applyOp(t, { type: "addStory", id: "d2", text: "Dadi ka achaar poore mohalle mein jaata tha. Nuskha unhone sirf Bua ko bataya hai.", by: "Pooja" });
  return applyOp(t, { type: "batch", people: [], rels: couple("d6", "d5", ["d12"]).concat(couple("d7", "d8", ["d13"]), couple("d9", "d10", ["d14"])) });
}
