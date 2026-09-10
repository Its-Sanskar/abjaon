import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';

export const clinicRoutes = Router();

// GET /api/v1/clinics (List/Search clinics with doctor availability count)
clinicRoutes.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { cityId, search, service } = req.query;

    const clinics = await prisma.clinic.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        ...(cityId ? { cityId: String(cityId) } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: String(search) } },
                { addressLine: { contains: String(search) } },
              ],
            }
          : {}),
      },
      include: {
        city: true,
        doctorAssocs: {
          where: { isActive: true },
          include: {
            doctor: true,
          },
        },
      },
    });

    // Format response and filter by service if requested
    const formatted = clinics
      .map((c) => {
        let parsedServices: string[] = [];
        try {
          parsedServices = JSON.parse(c.servicesOffered);
        } catch (e) {
          parsedServices = [];
        }

        return {
          id: c.id,
          name: c.name,
          clinicCode: c.clinicCode,
          address: c.addressLine,
          city: c.city.name,
          cityId: c.city.id,
          postalCode: c.postalCode,
          phone: c.phone,
          email: c.email,
          openingHours: `${c.openingTime} - ${c.closingTime}`,
          services: parsedServices,
          availableDoctorsCount: c.doctorAssocs.length,
          doctors: c.doctorAssocs.map((da) => ({
            id: da.doctor.id,
            fullName: da.doctor.fullName,
            specialization: da.doctor.specialization,
            consultationFee: da.doctor.consultationFee,
          })),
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

// GET /api/v1/clinics/:clinicId (Single Clinic details)
clinicRoutes.get('/:clinicId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const clinic = await prisma.clinic.findUnique({
      where: { id: clinicId },
      include: {
        city: true,
        doctorAssocs: {
          where: { isActive: true },
          include: { doctor: true },
        },
      },
    });

    if (!clinic) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found.', 404);
    }

    let services: string[] = [];
    try {
      services = JSON.parse(clinic.servicesOffered);
    } catch (e) {}

    return sendSuccess(res, {
      ...clinic,
      services,
      cityName: clinic.city.name,
      doctors: clinic.doctorAssocs.map((da) => da.doctor),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/clinics/:clinicId/slots (Get unbooked availability slots for doctor and date)
clinicRoutes.get('/:clinicId/slots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const { date, doctorId } = req.query;

    const slots = await prisma.doctorAvailabilitySlot.findMany({
      where: {
        clinicId,
        isBooked: false,
        isCancelled: false,
        ...(date ? { slotDate: String(date) } : {}),
        ...(doctorId ? { doctorId: String(doctorId) } : {}),
      },
      include: {
        doctor: true,
        clinic: true,
      },
      orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
    });

    const formatted = slots.map((s) => ({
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
