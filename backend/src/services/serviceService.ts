import { businessRepository } from '../repositories/businessRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import { NotFoundError } from '../utils/errors';

async function getAdminBusiness(adminId: string) {
  const business = await businessRepository.findByOwnerId(adminId);
  if (!business) {
    throw new NotFoundError('No se encontró un negocio asociado al administrador');
  }
  return business;
}

export const serviceService = {
  async listPublic() {
    const business = await businessRepository.findPrimary();
    if (!business) {
      return { business: null, services: [] };
    }
    const services = await serviceRepository.listByBusiness(business.id, false);
    return { business, services };
  },

  async listForAdmin(adminId: string) {
    const business = await getAdminBusiness(adminId);
    const services = await serviceRepository.listByBusiness(business.id, true);
    return { business, services };
  },

  async create(
    adminId: string,
    input: { name: string; durationMin: number; price: number }
  ) {
    const business = await getAdminBusiness(adminId);
    return serviceRepository.create({
      businessId: business.id,
      name: input.name.trim(),
      durationMin: input.durationMin,
      price: input.price,
    });
  },

  async update(
    adminId: string,
    serviceId: string,
    input: { name?: string; durationMin?: number; price?: number; active?: boolean }
  ) {
    const business = await getAdminBusiness(adminId);
    const updated = await serviceRepository.update(serviceId, business.id, {
      name: input.name?.trim(),
      durationMin: input.durationMin,
      price: input.price,
      active: input.active,
    });
    if (!updated) {
      throw new NotFoundError('Servicio no encontrado');
    }
    return updated;
  },

  async deactivate(adminId: string, serviceId: string) {
    const business = await getAdminBusiness(adminId);
    const deactivated = await serviceRepository.deactivate(serviceId, business.id);
    if (!deactivated) {
      throw new NotFoundError('Servicio no encontrado');
    }
    return deactivated;
  },
};
