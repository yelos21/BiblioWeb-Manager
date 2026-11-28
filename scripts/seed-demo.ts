import "dotenv/config";
import { prisma } from "../src/lib/prisma";

type EstadoEjemplar = "DISPONIBLE" | "PRESTADO" | "EN_REPARACION" | "BAJA";
type EstadoFisico = "NUEVO" | "BUENO" | "REGULAR" | "DETERIORADO";
type TipoDocumento = "DNI" | "PASAPORTE" | "CEDULA" | "OTRO";

type EjemplarSpec = {
  ubicacion: string;
  estadoFisico?: EstadoFisico;
  estado?: EstadoEjemplar;
  motivoBaja?: string;
};

type LibroSpec = {
  isbn: string;
  titulo: string;
  anio: number;
  categoria: string;
  editorial: string;
  autores: string[];
  ejemplares: EjemplarSpec[];
};

const copias = (n: number, ubicacion: string): EjemplarSpec[] =>
  Array.from({ length: n }, () => ({ ubicacion }));

// ISBN ficticios: solo sirven para la demo.
const libros: LibroSpec[] = [
  {
    isbn: "9789990000001",
    titulo: "La sombra del viento",
    anio: 2001,
    categoria: "Novela",
    editorial: "Planeta",
    autores: ["Carlos Ruiz Zafón"],
    ejemplares: copias(3, "Sala general"),
  },
  {
    isbn: "9789990000002",
    titulo: "Rayuela",
    anio: 1963,
    categoria: "Novela",
    editorial: "Alfaguara",
    autores: ["Julio Cortázar"],
    ejemplares: [...copias(2, "Sala general"), { ubicacion: "Depósito", estado: "EN_REPARACION", estadoFisico: "REGULAR" }],
  },
  {
    isbn: "9789990000003",
    titulo: "Don Quijote de la Mancha",
    anio: 1605,
    categoria: "Novela",
    editorial: "Alfaguara",
    autores: ["Miguel de Cervantes"],
    ejemplares: [
      ...copias(2, "Sala general"),
      { ubicacion: "Depósito", estado: "BAJA", estadoFisico: "DETERIORADO", motivoBaja: "Páginas dañadas por humedad" },
    ],
  },
  {
    isbn: "9789990000004",
    titulo: "Cien años de soledad",
    anio: 1967,
    categoria: "Novela",
    editorial: "Sudamericana",
    autores: ["Gabriel García Márquez"],
    ejemplares: copias(3, "Sala general"),
  },
  {
    isbn: "9789990000005",
    titulo: "El principito",
    anio: 1943,
    categoria: "Infantil",
    editorial: "Salamandra",
    autores: ["Antoine de Saint-Exupéry"],
    ejemplares: copias(2, "Sala infantil"),
  },
  {
    isbn: "9789990000006",
    titulo: "1984",
    anio: 1949,
    categoria: "Novela",
    editorial: "Debolsillo",
    autores: ["George Orwell"],
    ejemplares: copias(2, "Sala general"),
  },
  {
    isbn: "9789990000007",
    titulo: "Sapiens",
    anio: 2011,
    categoria: "Historia",
    editorial: "Debate",
    autores: ["Yuval Noah Harari"],
    ejemplares: copias(2, "Sala general"),
  },
  {
    isbn: "9789990000008",
    titulo: "Breve historia del tiempo",
    anio: 1988,
    categoria: "Ciencia",
    editorial: "Crítica",
    autores: ["Stephen Hawking"],
    ejemplares: copias(1, "Referencia"),
  },
  {
    isbn: "9789990000009",
    titulo: "Clean Code",
    anio: 2008,
    categoria: "Tecnología",
    editorial: "Pearson",
    autores: ["Robert C. Martin"],
    ejemplares: copias(2, "Referencia"),
  },
  {
    isbn: "9789990000010",
    titulo: "Buenos presagios",
    anio: 1990,
    categoria: "Novela",
    editorial: "Debolsillo",
    autores: ["Terry Pratchett", "Neil Gaiman"],
    ejemplares: copias(2, "Sala general"),
  },
];

type LectorSpec = {
  nombres: string;
  apellidos: string;
  tipoDocumento: TipoDocumento;
  identificacion: string;
  email: string;
  telefono: string;
  direccion: string;
};

const lectores: LectorSpec[] = [
  { nombres: "Lucía", apellidos: "Torres", tipoDocumento: "CEDULA", identificacion: "1025483921", email: "lucia.torres@example.com", telefono: "3001112233", direccion: "Calle 10 # 5-20" },
  { nombres: "Miguel", apellidos: "Rojas", tipoDocumento: "CEDULA", identificacion: "1032456789", email: "miguel.rojas@example.com", telefono: "3002223344", direccion: "Carrera 7 # 45-10" },
  { nombres: "Sofía", apellidos: "Castro", tipoDocumento: "CEDULA", identificacion: "1045678123", email: "sofia.castro@example.com", telefono: "3003334455", direccion: "Avenida 68 # 12-30" },
  { nombres: "Javier", apellidos: "Pérez", tipoDocumento: "PASAPORTE", identificacion: "AB123456", email: "javier.perez@example.com", telefono: "3004445566", direccion: "Calle 80 # 20-15" },
  { nombres: "María", apellidos: "López", tipoDocumento: "CEDULA", identificacion: "1056789012", email: "maria.lopez@example.com", telefono: "3005556677", direccion: "Transversal 3 # 9-44" },
  { nombres: "Ana", apellidos: "Sánchez", tipoDocumento: "OTRO", identificacion: "X9988776", email: "ana.sanchez@example.com", telefono: "3006667788", direccion: "Carrera 15 # 100-8" },
];

const DIA = 86_400_000;
const hoy = new Date();
const sumarDias = (base: Date, n: number) => new Date(base.getTime() + n * DIA);
const codigoInventario = (idLibro: number, copia: number) =>
  `BWM-${String(idLibro).padStart(5, "0")}-${String(copia).padStart(2, "0")}`;

async function main() {
  const admin = await prisma.usuario.findFirst({
    where: { rol: { nombre: "ADMINISTRADOR" } },
    orderBy: { id: "asc" },
  });
  if (!admin) throw new Error("No hay ningún administrador. Ejecuta primero `pnpm seed:admin`.");

  const regla = await prisma.reglaPrestamo.findFirst({
    where: { vigenteHasta: null },
    orderBy: { vigenteDesde: "desc" },
  });
  if (!regla) throw new Error("No hay una regla de préstamo vigente. Ejecuta primero `pnpm db:extras`.");

  // Categorías y editoriales
  const idCategoria = new Map<string, number>();
  for (const nombre of new Set(libros.map((l) => l.categoria))) {
    const fila = await prisma.categoria.upsert({ where: { nombre }, update: {}, create: { nombre } });
    idCategoria.set(nombre, fila.id);
  }
  const idEditorial = new Map<string, number>();
  for (const nombre of new Set(libros.map((l) => l.editorial))) {
    const fila = await prisma.editorial.upsert({ where: { nombre }, update: {}, create: { nombre } });
    idEditorial.set(nombre, fila.id);
  }

  // Autores (el nombre no es único en la base: se busca antes de crear)
  async function idAutor(nombre: string): Promise<number> {
    const existente = await prisma.autor.findFirst({
      where: { nombre: { equals: nombre, mode: "insensitive" } },
      orderBy: { id: "asc" },
    });
    return existente?.id ?? (await prisma.autor.create({ data: { nombre } })).id;
  }

  // Libros y ejemplares
  const idLibroPorIsbn = new Map<string, number>();
  for (const l of libros) {
    let libro = await prisma.libro.findUnique({ where: { isbn: l.isbn } });
    if (!libro) {
      const idsAutores: number[] = [];
      for (const nombre of l.autores) idsAutores.push(await idAutor(nombre));
      libro = await prisma.libro.create({
        data: {
          isbn: l.isbn,
          titulo: l.titulo,
          anioPublicacion: l.anio,
          idCategoria: idCategoria.get(l.categoria)!,
          idEditorial: idEditorial.get(l.editorial)!,
          autores: { create: idsAutores.map((id) => ({ idAutor: id })) },
        },
      });
    }
    idLibroPorIsbn.set(l.isbn, libro.id);

    const idLibro = libro.id;
    if ((await prisma.ejemplar.count({ where: { idLibro } })) === 0) {
      await prisma.ejemplar.createMany({
        data: l.ejemplares.map((e, i) => ({
          idLibro,
          numeroCopia: i + 1,
          codigoInventario: codigoInventario(idLibro, i + 1),
          ubicacion: e.ubicacion,
          estadoFisico: e.estadoFisico ?? "BUENO",
          estado: e.estado ?? "DISPONIBLE",
          motivoBaja: e.motivoBaja ?? null,
        })),
      });
    }
  }

  // Lectores
  const idLector = new Map<string, number>();
  for (const l of lectores) {
    const fila = await prisma.cliente.upsert({
      where: { email: l.email },
      update: {},
      create: { ...l, idUsuarioRegistro: admin.id },
    });
    idLector.set(l.email, fila.id);
  }

  // Préstamos de ejemplo
  async function ejemplarDe(isbn: string, copia: number) {
    return prisma.ejemplar.findUniqueOrThrow({
      where: { codigoInventario: codigoInventario(idLibroPorIsbn.get(isbn)!, copia) },
    });
  }

  async function prestamo(idCliente: number, idEjemplar: number, diasAtras: number) {
    const fechaPrestamo = sumarDias(hoy, -diasAtras);
    return prisma.prestamo.create({
      data: {
        idCliente,
        idEjemplar,
        idUsuarioRegistra: admin!.id,
        idRegla: regla!.id,
        diasPrestamo: regla!.diasPrestamo,
        fechaPrestamo,
        fechaVencimiento: sumarDias(fechaPrestamo, regla!.diasPrestamo),
      },
    });
  }

  async function sinPrestamos(email: string): Promise<number | null> {
    const id = idLector.get(email)!;
    return (await prisma.prestamo.count({ where: { idCliente: id } })) === 0 ? id : null;
  }

  // Lucía: dos préstamos activos
  const lucia = await sinPrestamos("lucia.torres@example.com");
  if (lucia) {
    for (const [isbn, diasAtras] of [["9789990000001", 3], ["9789990000004", 5]] as const) {
      const ej = await ejemplarDe(isbn, 1);
      await prestamo(lucia, ej.id, diasAtras);
      await prisma.ejemplar.update({ where: { id: ej.id }, data: { estado: "PRESTADO" } });
    }
  }

  // Miguel: un préstamo vencido
  const miguel = await sinPrestamos("miguel.rojas@example.com");
  if (miguel) {
    const ej = await ejemplarDe("9789990000002", 1);
    await prestamo(miguel, ej.id, regla.diasPrestamo + 10);
    await prisma.ejemplar.update({ where: { id: ej.id }, data: { estado: "PRESTADO" } });
  }

  // Sofía: devolución con 5 días de retraso -> multa pendiente y sanción vigente
  const sofia = await sinPrestamos("sofia.castro@example.com");
  if (sofia) {
    const ej = await ejemplarDe("9789990000003", 1);
    const p = await prestamo(sofia, ej.id, regla.diasPrestamo + 15);
    const fechaDevolucion = sumarDias(p.fechaVencimiento, 5);
    const devolucion = await prisma.devolucion.create({
      data: {
        idPrestamo: p.id,
        idUsuarioRecibe: admin.id,
        fecha: fechaDevolucion,
        estadoFisicoAlRecibir: "BUENO",
        estadoEjemplarResultante: "DISPONIBLE",
      },
    });
    const multa = await prisma.multa.create({
      data: {
        idDevolucion: devolucion.id,
        idCliente: sofia,
        idUsuarioCalcula: admin.id,
        diasRetraso: 5,
        monto: regla.multaPorDia.mul(5),
      },
    });
    await prisma.sancion.create({
      data: {
        idCliente: sofia,
        idMulta: multa.id,
        idUsuarioAplica: admin.id,
        motivo: "Devolución con 5 días de retraso",
        fechaInicio: fechaDevolucion,
        fechaFin: sumarDias(hoy, 7),
      },
    });
  }

  // Javier: devolución a tiempo, sin multa
  const javier = await sinPrestamos("javier.perez@example.com");
  if (javier) {
    const ej = await ejemplarDe("9789990000005", 1);
    const p = await prestamo(javier, ej.id, regla.diasPrestamo + 20);
    await prisma.devolucion.create({
      data: {
        idPrestamo: p.id,
        idUsuarioRecibe: admin.id,
        fecha: sumarDias(p.fechaVencimiento, -1),
        estadoFisicoAlRecibir: "BUENO",
        estadoEjemplarResultante: "DISPONIBLE",
      },
    });
  }

  console.log(
    `Demo lista: ${libros.length} libros, ${lectores.length} lectores y préstamos de ejemplo ` +
      "(activos, vencido, devuelto a tiempo y devuelto con multa y sanción).",
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });