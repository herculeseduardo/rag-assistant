import { Module } from '@nestjs/common';
import { InputGuardService } from './input-guard.service';

@Module({
  providers: [InputGuardService],
  exports: [InputGuardService],
})
export class GuardrailsModule {}
