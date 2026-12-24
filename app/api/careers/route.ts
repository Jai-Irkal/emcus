import { Resend } from "resend";
import { CareerTemplate } from "@/src/components/EmailTemplates/CareerTemplate";
import { sql } from "@/src/lib/neon";
import { OPEN_ROLES } from "@/src/data/careers.data";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    const nameValue = formData.get("name");
    const emailValue = formData.get("email");
    const roleIdValue = formData.get("roleId");
    const file = formData.get("resume") as File | null;

    if (
      typeof nameValue !== "string" ||
      typeof emailValue !== "string" ||
      typeof roleIdValue !== "string" ||
      !file
    ) {
      return Response.json({ error: "Missing fields" }, { status: 400 });
    }

    const name = nameValue.trim();
    const email = emailValue.trim().toLowerCase();
    const roleId = Number(roleIdValue);
    const job = OPEN_ROLES.find((openRole) => openRole.id === roleId);

    if (!name || !email || !job) {
      return Response.json(
        { error: "Invalid application details" },
        { status: 400 }
      );
    }

    // Convert file → base64 (Resend requirement)
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const [application] = await sql`
      INSERT INTO careers (name, email, "roleId")
      VALUES (${name}, ${email}, ${roleId})
      ON CONFLICT (email, "roleId") DO NOTHING
      RETURNING "roleId";
    `;

    if (!application) {
      return Response.json(
        { error: "You have already applied for this role." },
        { status: 409 }
      );
    }

    const resend = new Resend(process.env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: "EMCUS Careers <career@emcus.co.in>",
      to: ["info@emcus.co.in", "Suman.B@emcus.co.in", "Sivaranjini.D@emcus.co.in"],
      replyTo: email,
      subject: `New Job Application - ${job.role}`,
      react: CareerTemplate({ name, email, role: job.role }),
      attachments: [
        {
          filename: file.name,
          content: buffer.toString("base64"),
        },
      ],
    });

    if (error) {
      console.error("❌ Resend error:", error);
      return Response.json(
        {
          success: true,
          notificationSent: false,
          message: "Your application was saved, but the notification email could not be sent.",
        },
        { status: 202 }
      );
    }

    return Response.json({ success: true, data });
  } catch (error) {
    console.error("❌ Apply mail error:", error);
    return Response.json({ error: "Unable to submit application." }, { status: 500 });
  }
}