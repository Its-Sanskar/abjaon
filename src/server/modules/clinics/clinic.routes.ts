import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { getClinicTodayDateString, isSlotInFuture } from '../../utils/date-time.util.js';
import { z } from 'zod';

export const clinicRoutes = Router();

const DEFAULT_CLINIC_PHOTO = '/images/clinics/clinic-reception.jpg';

function parseServicesList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function summarizeReviews(reviews: Array<{ rating: number }>) {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  if (reviews.length === 0) {
    return { averageRating: 0, totalReviews: 0, distribution };
  }
  let sum = 0;
  for (const r of reviews) {
    sum += r.rating;
    const star = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[star] += 1;
  }
  return {
    averageRating: Number((sum / reviews.length).toFixed(1)),
    totalReviews: reviews.length,
    distribution,
  };
}

// GET /api/v1/clinics (List/Search verified active clinics with doctor, slot, photo & rating summary)
clinicRoutes.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { cityId, search, service } = req.query;
    const todayStr = getClinicTodayDateString();
    const now = new Date();

    const clinics = await prisma.clinic.findMany({
      where: {
        isActive: true,
        isVerified: true,
        deletedAt: null,
        ...(cityId ? { cityId: String(cityId) } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: String(search), mode: 'insensitive' } },
                { addressLine: { contains: String(search), mode: 'insensitive' } },
                { city: { name: { contains: String(search), mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        city: true,
        doctorAssocs: {
          where: {
            isActive: true,
            doctor: {
              isActive: true,
              isVerified: true,
              deletedAt: null,
            },
          },
          include: {
            doctor: true,
          },
        },
        slots: {
          where: {
            isBooked: false,
            isCancelled: false,
            slotDate: { gte: todayStr },
          },
          select: {
            doctorId: true,
            slotDate: true,
            startTime: true,
          },
          orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
        },
        reviews: {
          select: { rating: true },
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    const formatted = clinics
      .map((c) => {
        const parsedServices = parseServicesList(c.servicesOffered);
        const activeDoctorIds = new Set(c.doctorAssocs.map((da) => da.doctor.id));
        const doctorFutureSlots = new Map<string, { count: number; nextDate: string | null }>();

        for (const s of c.slots) {
          if (!activeDoctorIds.has(s.doctorId)) continue;
          if (!isSlotInFuture(s.slotDate, s.startTime, now)) continue;
          const prev = doctorFutureSlots.get(s.doctorId);
          if (!prev) {
            doctorFutureSlots.set(s.doctorId, { count: 1, nextDate: s.slotDate });
          } else {
            prev.count += 1;
          }
        }

        let clinicUpcomingSlotsCount = 0;
        let clinicNextAvailableDate: string | null = null;

        const doctors = c.doctorAssocs.map((da) => {
          const stats = doctorFutureSlots.get(da.doctor.id) || { count: 0, nextDate: null };
          clinicUpcomingSlotsCount += stats.count;
          if (stats.nextDate && (!clinicNextAvailableDate || stats.nextDate < clinicNextAvailableDate)) {
            clinicNextAvailableDate = stats.nextDate;
          }
          return {
            id: da.doctor.id,
            fullName: da.doctor.fullName,
            specialization: da.doctor.specialization,
            qualifications: da.doctor.qualifications,
            experienceYears: da.doctor.experienceYears,
            consultationFee: da.doctor.consultationFee,
            bio: da.doctor.bio,
            upcomingSlotsCount: stats.count,
            nextAvailableDate: stats.nextDate,
          };
        });

        const reviewSummary = summarizeReviews(c.reviews);

        return {
          id: c.id,
          name: c.name,
          clinicCode: c.clinicCode,
          address: c.addressLine,
          city: c.city.name,
          cityState: c.city.state,
          cityId: c.city.id,
          postalCode: c.postalCode,
          phone: c.phone,
          email: c.email,
          openingHours: `${c.openingTime} - ${c.closingTime}`,
          photoUrl: c.photoUrl || DEFAULT_CLINIC_PHOTO,
          services: parsedServices,
          availableDoctorsCount: doctors.length,
          upcomingSlotsCount: clinicUpcomingSlotsCount,
          nextAvailableDate: clinicNextAvailableDate,
          averageRating: reviewSummary.averageRating,
          reviewCount: reviewSummary.totalReviews,
          doctors,
        };
      })
      .filter((c) => {
        if (!service) return true;
        return c.services.some((s) => s.toLowerCase().includes(String(service).toLowerCase()));
      });

    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/clinics/:clinicId (Full Clinic Details + Specialist Doctors + Reviews)
clinicRoutes.get('/:clinicId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const todayStr = getClinicTodayDateString();
    const now = new Date();

    const clinic = await prisma.clinic.findFirst({
      where: {
        id: clinicId,
        isActive: true,
        isVerified: true,
        deletedAt: null,
      },
      include: {
        city: true,
        doctorAssocs: {
          where: {
            isActive: true,
            doctor: {
              isActive: true,
              isVerified: true,
              deletedAt: null,
            },
          },
          include: { doctor: true },
        },
        slots: {
          where: {
            isBooked: false,
            isCancelled: false,
            slotDate: { gte: todayStr },
          },
          select: {
            id: true,
            doctorId: true,
            slotDate: true,
            startTime: true,
            endTime: true,
          },
          orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!clinic) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found or not currently active.', 404);
    }

    const services = parseServicesList(clinic.servicesOffered);
    const activeDoctorIds = new Set(clinic.doctorAssocs.map((da) => da.doctor.id));

    const doctorSlotMap = new Map<
      string,
      Array<{ slotId: string; slotDate: string; startTime: string; endTime: string }>
    >();

    for (const s of clinic.slots) {
      if (!activeDoctorIds.has(s.doctorId)) continue;
      if (!isSlotInFuture(s.slotDate, s.startTime, now)) continue;
      const list = doctorSlotMap.get(s.doctorId) || [];
      list.push({
        slotId: s.id,
        slotDate: s.slotDate,
        startTime: s.startTime,
        endTime: s.endTime,
      });
      doctorSlotMap.set(s.doctorId, list);
    }

    let totalUpcomingSlotsCount = 0;
    const doctors = clinic.doctorAssocs.map((da) => {
      const docSlots = doctorSlotMap.get(da.doctor.id) || [];
      totalUpcomingSlotsCount += docSlots.length;
      return {
        id: da.doctor.id,
        fullName: da.doctor.fullName,
        registrationNumber: da.doctor.registrationNumber,
        medicalCouncil: da.doctor.medicalCouncil,
        qualifications: da.doctor.qualifications,
        specialization: da.doctor.specialization,
        experienceYears: da.doctor.experienceYears,
        consultationFee: da.doctor.consultationFee,
        profilePhotoUrl: da.doctor.profilePhotoUrl,
        bio: da.doctor.bio,
        upcomingSlotsCount: docSlots.length,
        nextAvailableDate: docSlots[0]?.slotDate || null,
        upcomingSlotsPreview: docSlots.slice(0, 4),
      };
    });

    const reviewsSummary = summarizeReviews(clinic.reviews);

    return sendSuccess(res, {
      id: clinic.id,
      name: clinic.name,
      clinicCode: clinic.clinicCode,
      addressLine: clinic.addressLine,
      postalCode: clinic.postalCode,
      phone: clinic.phone,
      email: clinic.email,
      openingTime: clinic.openingTime,
      closingTime: clinic.closingTime,
      openingHours: `${clinic.openingTime} - ${clinic.closingTime}`,
      photoUrl: clinic.photoUrl || DEFAULT_CLINIC_PHOTO,
      cityId: clinic.cityId,
      cityName: clinic.city.name,
      cityState: clinic.city.state,
      services,
      upcomingSlotsCount: totalUpcomingSlotsCount,
      doctors,
      reviewsSummary,
      reviews: clinic.reviews.map((r) => ({
        id: r.id,
        authorName: r.authorName,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        visitType: r.visitType,
        isVerified: r.isVerified,
        createdAt: r.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(5, 'Please write at least 5 characters for your review').max(1000),
  visitType: z.string().trim().max(80).optional(),
});

// POST /api/v1/clinics/:clinicId/reviews (Patient submits review for a clinic)
clinicRoutes.post('/:clinicId/reviews', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const { patientId } = req.user!;

    if (!patientId) {
      return sendError(res, 'PATIENT_REQUIRED', 'Only patient accounts can submit clinic reviews.', 403);
    }

    const validated = createReviewSchema.parse(req.body);

    const [clinic, patient, hasVisit] = await Promise.all([
      prisma.clinic.findFirst({
        where: { id: clinicId, isActive: true, isVerified: true, deletedAt: null },
        select: { id: true },
      }),
      prisma.patient.findUnique({
        where: { id: patientId },
        select: { id: true, fullName: true },
      }),
      prisma.appointment.findFirst({
        where: { clinicId, patientId },
        select: { id: true },
      }),
    ]);

    if (!clinic) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found or not active.', 404);
    }

    if (!patient) {
      return sendError(res, 'PATIENT_NOT_FOUND', 'Patient profile not found.', 404);
    }

    const review = await prisma.clinicReview.create({
      data: {
        clinicId: clinic.id,
        patientId: patient.id,
        authorName: patient.fullName.trim(),
        rating: validated.rating,
        title: validated.title || null,
        comment: validated.comment,
        visitType: validated.visitType || 'Patient Review',
        isVerified: Boolean(hasVisit),
      },
    });

    return sendSuccess(res, review, 201);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/clinics/:clinicId/slots (Get upcoming unbooked availability slots for verified active doctors)
clinicRoutes.get('/:clinicId/slots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const { date, doctorId, includePast } = req.query;
    const todayStr = getClinicTodayDateString();
    const now = new Date();
    const allowPast = includePast === 'true';

    const clinic = await prisma.clinic.findFirst({
      where: {
        id: clinicId,
        isActive: true,
        isVerified: true,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!clinic) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found or inactive.', 404);
    }

    const slots = await prisma.doctorAvailabilitySlot.findMany({
      where: {
        clinicId,
        isBooked: false,
        isCancelled: false,
        ...(date ? { slotDate: String(date) } : allowPast ? {} : { slotDate: { gte: todayStr } }),
        ...(doctorId ? { doctorId: String(doctorId) } : {}),
        doctor: {
          isActive: true,
          isVerified: true,
          deletedAt: null,
          clinicAssocs: {
            some: {
              clinicId,
              isActive: true,
            },
          },
        },
      },
      include: {
        doctor: true,
        clinic: true,
      },
      orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
    });

    const formatted = slots
      .filter((s) => allowPast || isSlotInFuture(s.slotDate, s.startTime, now))
      .map((s) => ({
        slotId: s.id,
        doctorId: s.doctorId,
        doctorName: s.doctor.fullName,
        specialization: s.doctor.specialization,
        clinicId: s.clinicId,
        clinicName: s.clinic.name,
        slotDate: s.slotDate,
        startTime: s.startTime,
        endTime: s.endTime,
        isBooked: s.isBooked,
        consultationFee: s.doctor.consultationFee,
      }));

    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});
