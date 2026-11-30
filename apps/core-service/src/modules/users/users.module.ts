import { Module } from '@nestjs/common';
import { MediaModule } from '../media';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersMapper } from './users.mapper';
import { UsersService } from './users.service';

@Module({
  imports: [MediaModule],
  controllers: [UsersController],
  providers: [UsersService, UsersRepository, UsersMapper],
  exports: [UsersService],
})
export class UsersModule {}
