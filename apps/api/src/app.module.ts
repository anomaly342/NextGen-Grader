import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { CredentialSetupGuard } from '@/common/guards/credential-setup.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { SessionMiddleware } from '@/common/middleware/session.middleware';
import { BullmqModule } from '@/bullmq/bullmq.module';
import { ClassroomsModule } from '@/classrooms/classrooms.module';
import { GradesModule } from '@/grades/grades.module';
import { JudgeModule } from '@/judge/judge.module';
import { ProblemsModule } from '@/problems/problems.module';
import { SubmissionsModule } from '@/submissions/submissions.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { RedisModule } from './redis/redis.module';
import { SessionsModule } from './sessions/sessions.module';
import { ClockModule } from './clock/clock.module';

/** Root NestJS module; registers app-wide session middleware and guards. */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    ClockModule,
    PrismaModule,
    RedisModule,
    BullmqModule,
    SessionsModule,
    AuthModule,
    ClassroomsModule,
    ProblemsModule,
    JudgeModule,
    SubmissionsModule,
    GradesModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Registration order is run order: a User still in Credential setup gets
    // CREDENTIAL_SETUP_REQUIRED before any Role check.
    { provide: APP_GUARD, useClass: CredentialSetupGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule {
  /** Loads the current User session onto `req.session` once per HTTP request. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(SessionMiddleware).forRoutes('{*path}');
  }
}
