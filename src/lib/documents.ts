import 'server-only';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { db } from '@/db';
import { documents, bookFiles } from '@/db/schema';
import { and, asc, eq } from 'drizzle-orm';
import { requireValue } from './security';
import type { Book } from './types';

const notes: Record<string,string[][]> = {
  Physics: [
    ['Electric fields describe the force that a small positive test charge would experience at a point. Field lines point away from positive charges and toward negative charges. Their density represents field strength.','Use E = F / q. A force of 0.006 N on a charge of 0.000002 C corresponds to a field of 3000 N/C.','How would the force on a test charge change if its charge doubled while the field stayed constant?'],
    ['Current measures the rate of flow of charge. A potential difference drives current through a conductor. For an ohmic conductor at constant temperature, voltage is proportional to current.','For a 6 ohm resistor connected across 12 V, I = V / R = 2 A. Power is P = VI = 24 W.','Two 6 ohm resistors are connected in series. Find the current when the supply is 12 V.'],
    ['A current-carrying conductor produces a magnetic field. The right-hand thumb rule connects the current direction with the circular field around a straight wire.','If the current reverses, the magnetic field direction reverses. A compass placed nearby deflects in the opposite direction.','Draw concentric circles around a straight wire and label the field direction.'],
    ['A light ray changes direction at the boundary between media when its speed changes. A ray entering a medium with higher refractive index bends toward the normal.','A converging lens forms a real inverted image on a screen when the object is beyond its focal point.','Describe the image when an object is placed between a convex lens and its focus.'],
    ['Interference happens when coherent light waves overlap. At certain locations, their displacements reinforce; at others, they cancel.','In a double-slit experiment, a larger screen distance increases fringe spacing when wavelength and slit separation stay fixed.','What happens to fringe spacing when the slit separation doubles?'],
    ['An atom has discrete electron energy levels. Absorption or emission of light corresponds to energy differences between those levels.','A transition from a higher energy level to a lower one emits a photon. The photon energy equals the difference in energy.','Explain why an element produces a characteristic line spectrum.'],
  ],
  Mathematics: [
    ['Every integer greater than one can be expressed as a product of prime numbers. This factorisation is unique apart from the order of its factors.','Use prime factors: 24 = 2 x 2 x 2 x 3 and 36 = 2 x 2 x 3 x 3. Their HCF is 12 and their LCM is 72.','Find the HCF and LCM of 42 and 56. Check that their product equals 42 x 56.'],
    ['A polynomial is a sum of terms with non-negative integer powers of a variable. A zero is a value of the variable for which the polynomial equals zero.','For p(x) = x^2 - 5x + 6, factorise as (x - 2)(x - 3). The zeros are 2 and 3.','Find the zeros of x^2 - 7x + 12 and verify their sum.'],
    ['A pair of linear equations represents two straight lines. The solution is their point of intersection, if one exists.','For x + y = 7 and x - y = 1, add the equations to get 2x = 8. Therefore x = 4 and y = 3.','Solve 2x + y = 11 and x - y = 1 using elimination.'],
    ['A quadratic equation has the form ax^2 + bx + c = 0, with a nonzero. Its discriminant b^2 - 4ac describes the nature of its roots.','For x^2 - 6x + 9 = 0 the discriminant is zero. The repeated root is 3.','Determine how many real roots x^2 + 2x + 5 = 0 has.'],
    ['Similar triangles have equal corresponding angles and proportional corresponding sides. Their areas scale with the square of the side ratio.','If corresponding sides are in a ratio of 2:3, the smaller area is 4/9 of the larger area.','Two similar triangles have areas 25 and 49 square units. Find their side ratio.'],
    ['For equally likely outcomes, probability is the number of favourable outcomes divided by the total number of possible outcomes.','A fair die has three even outcomes out of six. The probability of an even result is 3/6 = 1/2.','Calculate the probability of rolling a prime number on a fair six-sided die.'],
  ],
  Biology: [
    ['Cells are the basic structural and functional units of life. A selectively permeable plasma membrane separates each cell from its environment.','A plant cell typically has a cellulose wall, chloroplasts and a large central vacuole. An animal cell lacks a cellulose wall.','Compare the functions of the cell membrane and the cell wall.'],
    ['Genes are units of heredity. Different versions of the same gene are called alleles. A phenotype reflects genotype and environmental influences.','In a simple single-gene cross of Tt with Tt, the expected genotype ratio is 1 TT : 2 Tt : 1 tt.','Draw a Punnett square for a cross between Tt and tt.'],
    ['Photosynthesis captures light energy and stores it in organic molecules. Chloroplasts contain pigments that absorb light.','A plant can increase its photosynthetic rate as light intensity rises, until another factor such as carbon dioxide becomes limiting.','Explain why adding more light does not always increase photosynthesis.'],
    ['Human organ systems cooperate to maintain a stable internal environment. Gas exchange and circulation connect the lungs to respiring cells.','Oxygen diffuses across the thin alveolar surface into blood and is transported by haemoglobin.','Describe two adaptations of alveoli that help gas exchange.'],
    ['An ecosystem includes organisms and their physical environment. Energy flows through food chains while matter cycles between living and nonliving components.','Grass captures sunlight, a grazing animal consumes the grass, and decomposers recycle nutrients from remains.','Explain why energy transfer between trophic levels is incomplete.'],
    ['Biodiversity includes diversity within species, between species and across ecosystems. Conservation helps preserve ecological functions.','Protecting a natural forest preserves many interacting species in their original habitat. This is in-situ conservation.','Compare in-situ conservation with a seed bank.'],
  ],
  Chemistry: [
    ['A solution is a homogeneous mixture. Molarity is the number of moles of solute per litre of solution. It changes if the solution volume changes.','A solution containing 0.5 mol of solute in a final volume of 2 L has a molarity of 0.25 mol/L.','Calculate the molarity of 0.2 mol of solute in 500 mL of solution.'],
    ['Electrochemical cells connect chemical change with electrical energy. Oxidation is loss of electrons and reduction is gain of electrons.','In a galvanic cell, oxidation occurs at the anode while reduction occurs at the cathode. Electrons travel through the external circuit.','Distinguish the roles of an electrolyte and the external wire.'],
    ['Reaction rate measures concentration change per unit time. The rate law relates rate to the concentrations of reactants.','For a first-order reaction, doubling the reactant concentration doubles the initial rate, with temperature unchanged.','How does the initial rate change for a second-order reaction if concentration doubles?'],
    ['A coordination compound contains a central metal atom or ion surrounded by ligands. A ligand donates an electron pair to form a coordinate bond.','If six single-donor ligands attach to a central ion, its coordination number is six.','Explain why the number of ligands does not always equal the coordination number.'],
    ['A functional group is the part of an organic molecule responsible for a characteristic set of chemical properties.','An alcohol contains a hydroxyl group bonded to a saturated carbon. A carboxylic acid contains a carboxyl group.','Identify the functional group in ethanol and in ethanoic acid.'],
    ['Carbohydrates, proteins, lipids and nucleic acids perform different roles in living systems. Many large biological molecules consist of smaller repeating units.','Proteins are made of amino acids joined by peptide bonds. Their function depends on the arrangement of these amino acids.','Contrast the building blocks of proteins and carbohydrates.'],
  ],
};
const ascii=(s:string)=>s.replace(/[^\x20-\x7e]/g,'-');
export async function demoPdf(book:Book, preview=false) {
  const pdf=await PDFDocument.create();const serif=await pdf.embedFont(StandardFonts.TimesRomanBold), regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const purple=rgb(.34,.21,.68),ink=rgb(.12,.12,.18),muted=rgb(.40,.39,.47);
  const count=preview?Math.min(3,book.chapters.length+2):book.chapters.length+2;
  pdf.setTitle(ascii(book.title)+(preview?' - Three-page preview':''));pdf.setAuthor('Chapterly');
  for(let i=0;i<count;i++){
    const page=pdf.addPage([595,842]);page.drawRectangle({x:0,y:815,width:595,height:27,color:purple});
    page.drawText('CHAPTERLY  /  STUDY EDITIONS',{x:46,y:764,size:10,font:bold,color:purple});
    const para=(text:string,y:number,size=12,color=ink,font=regular)=>{let line='';for(const word of ascii(text).split(' ')){if(font.widthOfTextAtSize(line+word,size)>497){page.drawText(line.trim(),{x:46,y,size,font,color});y-=size*1.65;line='';}line+=word+' ';}if(line.trim())page.drawText(line.trim(),{x:46,y,size,font,color});return y-size*1.8;};
    if(i===0){let y=para(book.title,650,38,purple,serif);y=para(`Class ${book.grade}  |  ${book.board}  |  ${book.subject}`,y-12,13,muted);para(book.description,y-40,17);para('Your revision companion',350,19,purple,serif);para('Read each concept, follow the example, and attempt the recall question without looking at the notes. Return to the chapter a day later and check what you remember.',307);para('Original demonstration edition. This sample is not an official board publication.',160,10,muted);}
    else if(i===1){para('Your study plan',680,32,purple,serif);para('CONTENTS',619,10,muted,bold);book.chapters.slice(0,14).forEach((c,j)=>para(`${String(j+1).padStart(2,'0')}   ${c}`,575-j*30,13));}
    else{const index=i-2;const lesson=notes[book.subject]?.[index%6]||['Use this chapter to organise your understanding of '+book.chapters[index]+'.','Write a short example in your own words.','Explain the central idea without looking at the notes.'];para(`CHAPTER ${String(index+1).padStart(2,'0')}`,701,11,purple,bold);let y=para(book.chapters[index],658,28,ink,serif);for(const [j,label] of ['The core idea','Worked example','Check your recall'].entries()){y=para(label,y-23,15,purple,bold);y=para(lesson[j],y-3,12);}}
    page.drawLine({start:{x:46,y:65},end:{x:548,y:65},thickness:.6,color:rgb(.83,.81,.87)});page.drawText(preview?'FREE PREVIEW  /  CHAPTERLY':'CHAPTERLY  /  DEMONSTRATION EDITION',{x:46,y:46,size:8,font:bold,color:muted});page.drawText(`${i+1} / ${count}`,{x:507,y:46,size:9,font:regular,color:muted});
  }return Buffer.from(await pdf.save());
}
export async function getPdf(book:Book,preview=false,demo=false,fileId?:string) {
  if(fileId){
    const [f]=await db.select({content:preview?bookFiles.preview:bookFiles.full}).from(bookFiles).where(and(eq(bookFiles.bookId,book.id),eq(bookFiles.id,fileId)));
    if(f?.content)return Buffer.from(f.content,'base64');
  }
  if(book.hasFile){
    const [first]=await db.select({content:preview?bookFiles.preview:bookFiles.full}).from(bookFiles).where(eq(bookFiles.bookId,book.id)).orderBy(asc(bookFiles.position)).limit(1);
    if(first?.content)return Buffer.from(first.content,'base64');
    const [doc]=await db.select({content:preview?documents.preview:documents.full}).from(documents).where(eq(documents.bookId,book.id));
    if(doc?.content)return Buffer.from(doc.content,'base64');
  }
  return demoPdf(book,preview);
}
export async function getAllBookPdfs(book:Book):Promise<{id:string;title:string;bytes:Buffer}[]> {
  const files=await db.select({id:bookFiles.id,title:bookFiles.title,full:bookFiles.full}).from(bookFiles).where(eq(bookFiles.bookId,book.id)).orderBy(asc(bookFiles.position));
  if(files.length>0){
    return files.map((f: any)=>({id:f.id,title:f.title,bytes:Buffer.from(f.full,'base64')}));
  }
  if(book.hasFile){
    const [doc]=await db.select({full:documents.full}).from(documents).where(eq(documents.bookId,book.id));
    if(doc?.full)return [{id:book.id,title:`${book.title}.pdf`,bytes:Buffer.from(doc.full,'base64')}];
  }
  const demo=await demoPdf(book,false);
  return [{id:book.id,title:`${book.title}.pdf`,bytes:demo}];
}
export async function splitUploadedPdf(file:File){
  requireValue(file.size>0&&file.size<=20*1024*1024,'Upload a PDF under 20 MB.');const bytes=Buffer.from(await file.arrayBuffer());requireValue(bytes.subarray(0,5).toString()==='%PDF-','This file is not a PDF.');
  let doc:PDFDocument;try{doc=await PDFDocument.load(bytes);}catch{throw new Error('PDF_PARSE');}
  const pages=doc.getPageCount();requireValue(pages>=4&&pages<=1500,'A book must contain between 4 and 1,500 pages.');
  const excerpt=await PDFDocument.create();for(const p of await excerpt.copyPages(doc,[0,1,2]))excerpt.addPage(p);
  return {full:bytes.toString('base64'),preview:Buffer.from(await excerpt.save()).toString('base64'),pages};
}
