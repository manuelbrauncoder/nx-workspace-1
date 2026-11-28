import { Service } from '@angular/core';
import { DtoMapper } from '../dto-mapper';
import { Demo } from './demo';
import { DemoDto } from './demo.dto';

@Service()
export class DemoDtoMapper extends DtoMapper<DemoDto, Demo> {
  toModel(dto: DemoDto): Demo {
    return { expiresAt: new Date(dto.expiresAt) };
  }

  toDto(demo: Demo): DemoDto {
    return { expiresAt: demo.expiresAt.toISOString() };
  }
}
